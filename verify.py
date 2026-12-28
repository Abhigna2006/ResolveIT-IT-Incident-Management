"""Run against disposable demo data. Reads local keys from environment."""
import json, os, urllib.request, urllib.error
def call(role, code=200, **kw):
    data=json.dumps(kw).encode() if kw else None
    req=urllib.request.Request('http://127.0.0.1:4220/api/desk',data,{'X-Desk':os.environ['DESK_'+role.upper()],'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req) as r:
            assert r.status==code
            return json.load(r)['board']
    except urllib.error.HTTPError as e:
        assert e.code==code,(code,e.code)
b=call('Admin')
assert any(t['escalated'] for t in b['tickets'])
c=dict(action='Create',title='VPN offline',detail='Cannot connect',asset='VPN-01',priority=2,version=b['version'])
b=call('Employee',**c)
call('Employee',409,**c)
t=b['tickets'][-1]
assert t['team']=='Network' and t['due']-t['created']==14400000
k=dict(id=t['id'],version=b['version'])
call('Employee',403,action='Working',**k)
call('Engineer',403,action='Assign',value='Access',**k)
for role,action,value in [('Admin','Assign','Access'),('Engineer','Working',''),('Employee','Comment','Still offline'),('Engineer','Resolved','Reset account'),('Engineer','Reopen','')]:
    b=call(role,action=action,value=value,**k)
    k['version']=b['version']
    t=b['tickets'][-1]
    assert t['log'][-1]['action']==action
assert t['status']=='Open' and t['team']=='Access' and len(t['log'])==6
print('PASS routing, SLA, escalation, role restrictions, stale write, assignment, work, comment, resolve, reopen and audit')
