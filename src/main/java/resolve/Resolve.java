package resolve;
import java.util.*;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;

@SpringBootApplication
@RestController
public class Resolve {
    public static void main(String[] args){ SpringApplication.run(Resolve.class,args); }
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final ObjectMapper json=new ObjectMapper();
    private final Map<String,String> keys=new HashMap<>();
    private static final List<String> teams=List.of("Network","Access","Hardware","Applications");
    private static final List<String> assets=List.of("VPN-01","SSO-02","LAP-17","ERP-04","WIFI-03");
    public Resolve(JdbcTemplate db,TransactionTemplate tx){
        this.db=db;this.tx=tx;
        db.execute("CREATE TABLE IF NOT EXISTS desk (id INT PRIMARY KEY, payload MEDIUMTEXT NOT NULL)");
        for(String role:List.of("Employee","Engineer","Admin")){
            String key=Optional.ofNullable(System.getenv("DESK_"+role.toUpperCase())).filter(x->x.length()>=20).orElseGet(()->UUID.randomUUID().toString());
            if(keys.put(key,role)!=null)throw new IllegalArgumentException("Use different role keys");
            if(System.getenv("DESK_"+role.toUpperCase())==null||System.getenv("DESK_"+role.toUpperCase()).length()<20)
                System.out.println(role+" local sign-in key = "+key);
        }
        if(db.queryForObject("SELECT COUNT(*) FROM desk",Integer.class)==0){
            Board b=new Board();
            String[] titles={"VPN gateway unavailable","SSO login loop","Laptop battery drains quickly","ERP export returns blank file","WiFi packet loss","Password reset email missing","Monitor flickers on wake"};
            for(int i=0;i<titles.length;i++){
                Ticket t=create(b,titles[i],"Sample incident for investigation",assets.get(i%5),1+i%4,System.currentTimeMillis()-(i==0?75:i*13)*60000L);
                if(i==1||i==4)update(t,"Working","Engineer","Investigating reported issue");
                if(i==3)update(t,"Resolved","Engineer","Invalid export filter. Reset filter and verified output.");
            }
            db.update("INSERT INTO desk VALUES (1,?)",encode(b));
        }
    }
    public static class Board {public int version=0;public List<Ticket> tickets=new ArrayList<>();}
    public static class Ticket {
        public int id,priority;
        public String title,detail,asset,team,status="Open",owner;
        public long created,due,closed;
        public boolean escalated;
        public List<Entry> log=new ArrayList<>();
    }
    public record Entry(long time,String actor,String action,String note){}
    public record Command(String action,int version,int id,String title,String detail,String asset,int priority,String value){}
    static void check(boolean valid){if(!valid)throw new ResponseStatusException(HttpStatus.BAD_REQUEST);}
    static String field(String s,int max){check(s!=null&&!s.isBlank()&&s.length()<=max);return s.strip();}
    static String classify(String s){
        s=s.toLowerCase(Locale.ROOT);
        if(s.matches("(?s).*(vpn|wi-?fi|gateway|network|packet|router).*"))return "Network";
        if(s.matches("(?s).*(password|sso|login|permission|access).*"))return "Access";
        if(s.matches("(?s).*(laptop|monitor|printer|battery|keyboard).*"))return "Hardware";
        return "Applications";
    }
    static void assign(Ticket t,String team){
        check(teams.contains(team));t.team=team;
        t.owner=List.of("Nisha","Arjun","Maya","Dev").get(teams.indexOf(team));
    }
    static Ticket create(Board b,String title,String detail,String asset,int p,long now){
        check(p>=1&&p<=4&&assets.contains(asset));
        Ticket t=new Ticket();t.id=1001+b.tickets.size();t.title=field(title,110);t.detail=field(detail,1200);t.asset=asset;t.priority=p;
        t.created=now;t.due=now+new long[]{0,1,4,12,24}[p]*3600000;
        assign(t,classify(title+" "+detail));t.log.add(new Entry(now,"Employee","Created",t.team+" • "+t.owner));b.tickets.add(t);return t;
    }
    static void update(Ticket t,String action,String role,String value){
        long now=System.currentTimeMillis();String note="";
        switch(action){
            case "Comment" -> note=field(value,1200);
            case "Assign" -> {if(!role.equals("Admin"))throw new ResponseStatusException(HttpStatus.FORBIDDEN);check(!t.status.equals("Resolved"));assign(t,value);note=t.team+" • "+t.owner;}
            case "Working","Resolved","Reopen" -> {
                if(role.equals("Employee"))throw new ResponseStatusException(HttpStatus.FORBIDDEN);
                check(action.equals("Reopen")==t.status.equals("Resolved"));
                if(action.equals("Working"))check(t.status.equals("Open"));
                if(action.equals("Resolved")){note=field(value,1200);t.closed=now;}else t.closed=0;
                t.status=action.equals("Reopen")?"Open":action;
            }
            default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
        }
        t.log.add(new Entry(now,role,action,note));
    }
    String encode(Board b){try{return json.writeValueAsString(b);}catch(Exception e){throw new IllegalStateException(e);}}
    Board read(){String raw=db.queryForObject("SELECT payload FROM desk WHERE id=1 FOR UPDATE",String.class);
        try{return json.readValue(raw,Board.class);}catch(Exception e){throw new IllegalStateException(e);}}
    String auth(String token,HttpServletRequest request){
        if(!Set.of("localhost","127.0.0.1").contains(request.getServerName())||!keys.containsKey(token))throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        return keys.get(token);
    }
    Map<String,Object> process(String role,Command cmd){
        return tx.execute(status->{
            Board b=read(); boolean dirty=false;
            if(cmd!=null){
                if(cmd.version()!=b.version)throw new ResponseStatusException(HttpStatus.CONFLICT);
                if("Create".equals(cmd.action()))create(b,cmd.title(),cmd.detail(),cmd.asset(),cmd.priority(),System.currentTimeMillis());
                else{
                    check(cmd.action()!=null);
                    Ticket t=b.tickets.stream().filter(x->x.id==cmd.id()).findFirst().orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
                    update(t,cmd.action(),role,cmd.value());
                }
                dirty=true;
            }
            long now=System.currentTimeMillis();
            for(Ticket t:b.tickets)if(!t.escalated&&now>=t.due&&!t.status.equals("Resolved")){
                t.escalated=true;t.log.add(new Entry(now,"System","Escalated","SLA breached • admin review"));dirty=true;
            }
            if(dirty){b.version++;db.update("UPDATE desk SET payload=? WHERE id=1",encode(b));}
            return Map.of("role",role,"board",b);
        });
    }
    @GetMapping("/api/desk")
    public Map<String,Object> get(@RequestHeader("X-Desk") String token,HttpServletRequest req){return process(auth(token,req),null);}
    @PostMapping("/api/desk")
    public Map<String,Object> post(@RequestHeader("X-Desk") String token,HttpServletRequest req,@RequestBody Command cmd){return process(auth(token,req),cmd);}
}
