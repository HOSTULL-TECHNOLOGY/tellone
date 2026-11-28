# Hand-written SQL (run in phpMyAdmin)

Normal schema changes are Laravel migrations in `../migrations/`. Put a `.sql` file here only when something must be
run by hand in phpMyAdmin on the live database (for example a read-only check or a one-off repair).

CI checks every `.sql` file in the repository with `tools/sql-lint.mjs`. Run it yourself with `node tools/sql-lint.mjs`.

## Rules

1. **Never mention `information_schema`.** In phpMyAdmin any query that touches it switches the session to that
   database, and the next statements run in the wrong place.
2. **Never a database dump.** No `/*!` or `/*M!` comments and no `SET`, `LOCK`, `UNLOCK`, `DELIMITER` or `USE`
   statements.
3. **No `CREATE DATABASE` or `DROP DATABASE`.**
4. **Qualify every table** with backticks and the database name: `` `tbhonecom_tbhonebd`.`users` ``.
   The linter reads the name from `SQL_DB_NAME` (default `tbhonecom_tbhonebd`).
5. **Portable:** it must run on MySQL 5.7+ and MariaDB 10.3+.
6. **Timestamps:** the server has `explicit_defaults_for_timestamp` OFF. Declare every `TIMESTAMP` column
   `NULL DEFAULT NULL` or with an explicit default, never a bare `TIMESTAMP NOT NULL`.

## Before and after any change to live data

Take a fingerprint (row counts plus checksums of the affected tables), run the change, take the fingerprint again and
compare. Real members' rows must not change unless that is the purpose of the script. Destructive scripts are never
run automatically.
