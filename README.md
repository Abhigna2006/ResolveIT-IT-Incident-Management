# ResolveIT
Single-workspace incident management lab. The hosted UI is a standalone browser demo with sample records, a role switcher and localStorage. Use fictional data. The Java app is a separate persistent service with role checks, transaction locking and version conflicts.

## Windows
For a GitHub clone or source ZIP, install JDK 21 and Maven 3.9 and ensure both java and mvn are on PATH. Double-click Start-Windows.bat to build and run. The separately packaged ZIP with resolveit.jar requires only Java 21. Wait for the server, open http://127.0.0.1:4220 and copy the Admin sign-in key from the local terminal. Keep that window open. Use Ctrl+C to stop. Keys change on restart. The data stays in resolveit.mv.db.

## Exercise
Use Employee to report a VPN incident. Routing matches keywords to one of four teams with a designated owner each. Filter by priority, open the ticket and comment. Sign in as Admin to reassign it. An Engineer can start work, record the cause and fix, resolve and reopen. Check Reports for audit history, mean resolution time, CSV export and Print to PDF. Assets are a fixed directory with incident history. Guides offer troubleshooting suggestions. All roles see the shared queue. Role keys represent teams rather than individual accounts.

P1 through P4 have 1, 4, 12 and 24 hour deadlines. Overdue tickets are flagged once for review when the desk is accessed. An open dashboard refreshes every 15 seconds outside active input and dialogs. Reopening preserves the original deadline. No external messages are sent.

## Source
JDK 21 and Maven 3.9: mvn clean package then java -jar target/resolveit-1.0.0.jar. Rebuild after editing dist. H2 is the default. For optional MySQL 8.4 set DB_PASSWORD in an untracked .env file and run docker compose up --build. Use only one local server at a time. Keep all roles and logs private. Do not expose this development server to the internet.

GET /api/desk and POST /api/desk use X-Desk keys. Supply distinct DESK_ADMIN, DESK_EMPLOYEE and DESK_ENGINEER environment variables of at least 20 characters to override generated keys. For a disposable in-memory test use java -jar resolveit.jar --spring.datasource.url=jdbc:h2:mem:test then run python verify.py with those same variables in another terminal. Tests create and change tickets.
The board is one JSON snapshot locked in a SQL transaction. A stale version returns 409. This design is for a small single-desk exercise. Production deployment would require individual authentication, normalized storage and background escalation.
