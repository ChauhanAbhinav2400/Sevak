FROM postgis/postgis:16-3.5
COPY infrastructure/database/init.sh /docker-entrypoint-initdb.d/10-sevak.sh
RUN chmod 0755 /docker-entrypoint-initdb.d/10-sevak.sh
EXPOSE 5432
