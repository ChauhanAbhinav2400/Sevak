FROM rabbitmq:4-management
COPY infrastructure/rabbitmq/entrypoint.sh /usr/local/bin/sevak-rabbitmq-entrypoint
RUN chmod 0755 /usr/local/bin/sevak-rabbitmq-entrypoint
ENTRYPOINT ["/usr/local/bin/sevak-rabbitmq-entrypoint"]
CMD ["rabbitmq-server"]
EXPOSE 5672 15672
