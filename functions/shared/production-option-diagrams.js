/* Hand-written diagram repairs for cached production cards whose options name
   a component that was never one of the card's nodes (for example option C
   "Memcached with TTL" drawn on the Redis Cluster node, or option D
   "Hazelcast" drawn as the CDN path). Each repair adds the missing component
   nodes and replaces the affected options' flows so the post-answer compare
   diagram shows every option on its own components.

   Applied when cards are read from KV (functions/api/generate.js) and to the
   bundled snapshots by scripts/repair-option-diagrams.mjs. Idempotent. */

const flow = (from, to, verb, kind = 'sync') => ({ from, to, verb, kind });

export const PRODUCTION_OPTION_DIAGRAM_REPAIRS = {
  'api-design-gen-1785309798717': {
    nodes: ['Memcached Cluster', 'Hazelcast Data Grid'],
    options: {
      C: [
        flow('Java Spring Boot Application', 'Memcached Cluster', 'reads feed cached with 1s TTL'),
        flow('Memcached Cluster', 'Java Spring Boot Application', 'returns cached feed on hit'),
        flow('Java Spring Boot Application', 'PostgreSQL Database', 'queries feed on cache miss'),
        flow('PostgreSQL Database', 'Java Spring Boot Application', 'returns feed rows'),
        flow('Java Spring Boot Application', 'PostgreSQL Database', 'writes updates directly'),
        flow('PostgreSQL Database', 'Java Spring Boot Application', 'notifies on content update', 'callback'),
        flow('Java Spring Boot Application', 'Memcached Cluster', 'invalidates cache asynchronously', 'async')
      ],
      D: [
        flow('Java Spring Boot Application', 'Hazelcast Data Grid', 'reads feed from replicated maps'),
        flow('Hazelcast Data Grid', 'Java Spring Boot Application', 'returns feed from memory'),
        flow('Java Spring Boot Application', 'Hazelcast Data Grid', 'writes new content to maps, bypassing PostgreSQL')
      ]
    }
  },
  'api-design-gen-1785308031333': {
    nodes: ['Apache + MySQL Server'],
    options: {
      C: [
        flow('HAProxy', 'Apache + MySQL Server', 'routes every request to one instance'),
        flow('Apache + MySQL Server', 'HAProxy', 'returns response', 'callback')
      ]
    }
  },
  'databases-gen-1785307992817': {
    nodes: ['MySQL Primary + Read Replicas', 'MongoDB Sharded Cluster', 'Amazon DynamoDB + DAX'],
    options: {
      A: [
        flow('API Server (Node.js)', 'MySQL Primary + Read Replicas', 'writes to app-sharded primary'),
        flow('API Server (Node.js)', 'MySQL Primary + Read Replicas', 'reads from read replicas'),
        flow('MySQL Primary + Read Replicas', 'API Server (Node.js)', 'returns possibly lagging rows')
      ],
      C: [
        flow('API Server (Node.js)', 'MongoDB Sharded Cluster', 'writes to shards'),
        flow('API Server (Node.js)', 'MongoDB Sharded Cluster', 'reads eventually consistent data', 'async'),
        flow('MongoDB Sharded Cluster', 'API Server (Node.js)', 'returns possibly stale documents')
      ],
      D: [
        flow('API Server (Node.js)', 'Amazon DynamoDB + DAX', 'reads through DAX cache'),
        flow('API Server (Node.js)', 'Amazon DynamoDB + DAX', 'writes with strong consistency'),
        flow('Amazon DynamoDB + DAX', 'API Server (Node.js)', 'returns items')
      ]
    }
  },
  'databases-gen-1785311496718': {
    nodes: ['PostgreSQL Primary + Read Replicas', 'Vertically Scaled PostgreSQL', 'Multi-master MySQL + Proxy'],
    options: {
      A: [
        flow('Application Server', 'PostgreSQL Primary + Read Replicas', 'writes posts to the single primary'),
        flow('Application Server', 'PostgreSQL Primary + Read Replicas', 'reads feeds from replicas'),
        flow('PostgreSQL Primary + Read Replicas', 'Application Server', 'returns rows'),
        flow('Application Server', 'Redis Cache Cluster', 'caches feeds ephemerally', 'async')
      ],
      C: [
        flow('Application Server', 'Vertically Scaled PostgreSQL', 'queries through connection pool'),
        flow('Vertically Scaled PostgreSQL', 'Application Server', 'serves from in-memory query cache'),
        flow('Application Server', 'Vertically Scaled PostgreSQL', 'writes posts')
      ],
      D: [
        flow('Application Server', 'Multi-master MySQL + Proxy', 'writes posts to any master via proxy'),
        flow('Application Server', 'Multi-master MySQL + Proxy', 'reads feeds via proxy'),
        flow('Multi-master MySQL + Proxy', 'Application Server', 'returns rows')
      ]
    }
  },
  'observability-gen-1785307943173': {
    nodes: ['Datadog', 'Prometheus + Thanos, Loki, Jaeger', 'AWS CloudWatch', 'Elasticsearch'],
    options: {
      A: [
        flow('Istio', 'Datadog', 'sends full-granularity traces', 'async'),
        flow('NGINX', 'Datadog', 'ships every access log', 'async'),
        flow('Kubernetes', 'Datadog', 'ships all service logs and traces', 'async')
      ],
      B: [
        flow('Prometheus + Thanos, Loki, Jaeger', 'Istio', 'scrapes mesh metrics'),
        flow('Prometheus + Thanos, Loki, Jaeger', 'NGINX', 'scrapes metrics'),
        flow('Istio', 'Prometheus + Thanos, Loki, Jaeger', 'exports traces to Jaeger', 'async'),
        flow('NGINX', 'Prometheus + Thanos, Loki, Jaeger', 'streams logs to Loki', 'async'),
        flow('Kubernetes', 'Prometheus + Thanos, Loki, Jaeger', 'streams service logs to Loki', 'async')
      ],
      C: [
        flow('Kubernetes', 'AWS CloudWatch', 'sends default logs and metrics', 'async'),
        flow('NGINX', 'AWS CloudWatch', 'sends default access logs', 'async')
      ],
      D: [
        flow('NGINX', 'Istio', 'propagates correlation ID to', 'callback'),
        flow('Istio', 'Kubernetes', 'propagates correlation ID to', 'callback'),
        flow('Kubernetes', 'Kafka', 'ships logs with correlation IDs', 'async'),
        flow('Kafka', 'Elasticsearch', 'indexes logs', 'async')
      ]
    }
  },
  'queues-gen-1785309937957': {
    nodes: ['Redis List', 'AWS SQS + Dead Letter Queue', 'Apache Kafka'],
    options: {
      A: [
        flow('Order API (Spring Boot)', 'Redis List', 'pushes order onto list'),
        flow('Worker Pool (Python Celery)', 'Redis List', 'polls with BRPOP'),
        flow('Redis List', 'Worker Pool (Python Celery)', 'returns queued order')
      ],
      B: [
        flow('Order API (Spring Boot)', 'AWS SQS + Dead Letter Queue', 'sends order message', 'async'),
        flow('AWS SQS + Dead Letter Queue', 'Worker Pool (Python Celery)', 'delivers messages', 'async'),
        flow('Worker Pool (Python Celery)', 'Order Database (PostgreSQL)', 'checks idempotency and updates status'),
        flow('Worker Pool (Python Celery)', 'AWS SQS + Dead Letter Queue', 'acks (deletes) processed message')
      ],
      C: [
        flow('Order API (Spring Boot)', 'Apache Kafka', 'publishes to a topic per order type', 'async'),
        flow('Apache Kafka', 'Worker Pool (Python Celery)', 'delivers to single consumer group', 'async')
      ]
    }
  },
  'queues-gen-1785307791427': {
    nodes: ['RabbitMQ (direct exchange)', 'Amazon SQS FIFO'],
    options: {
      A: [
        flow('Order Processing Workers (Golang)', 'RabbitMQ (direct exchange)', 'publishes to per-restaurant queue', 'async'),
        flow('RabbitMQ (direct exchange)', 'Order Processing Workers (Golang)', 'delivers from per-restaurant queue', 'async')
      ],
      C: [
        flow('Order Processing Workers (Golang)', 'Amazon SQS FIFO', 'sends to per-restaurant FIFO queue', 'async'),
        flow('Amazon SQS FIFO', 'Order Processing Workers (Golang)', 'delivers in FIFO order', 'async')
      ]
    }
  },
  'queues-gen-1785292786255': {
    nodes: ['RabbitMQ Queue', 'Amazon SQS FIFO', 'AWS Lambda Consumers', 'Amazon DynamoDB'],
    options: {
      C: [
        flow('Nginx Rate-Limiting Reverse Proxy', 'Booking API Service (Go)', 'forwards'),
        flow('Booking API Service (Go)', 'RabbitMQ Queue', 'publishes to single queue', 'async'),
        flow('RabbitMQ Queue', 'Booking API Service (Go)', 'delivers to competing consumers', 'async'),
        flow('Redis for idempotency tokens', 'Booking API Service (Go)', 'reads seat availability'),
        flow('Booking API Service (Go)', 'Postgres with optimistic locking', 'writes'),
        flow('Postgres with optimistic locking', 'Booking API Service (Go)', 'returns seat claim result'),
        flow('Booking API Service (Go)', 'Web Client (React)', 'confirms')
      ],
      D: [
        flow('Nginx Rate-Limiting Reverse Proxy', 'Booking API Service (Go)', 'forwards'),
        flow('Booking API Service (Go)', 'Amazon SQS FIFO', 'sends to seat-category FIFO queue', 'async'),
        flow('Amazon SQS FIFO', 'AWS Lambda Consumers', 'triggers', 'async'),
        flow('AWS Lambda Consumers', 'Amazon DynamoDB', 'claims seat with conditional write'),
        flow('Amazon DynamoDB', 'AWS Lambda Consumers', 'returns claim result'),
        flow('AWS Lambda Consumers', 'Web Client (React)', 'confirms booking', 'callback')
      ]
    }
  }
};

/* Returns the card with its diagram repair applied, or the card unchanged
   when no repair exists. Never mutates the input. */
export function repairOptionDiagram(card) {
  const repair = PRODUCTION_OPTION_DIAGRAM_REPAIRS[card?.id];
  if (!repair || !Array.isArray(card?.nodes)) return card;
  const nodes = [...card.nodes];
  for (const node of repair.nodes) {
    if (!nodes.includes(node)) nodes.push(node);
  }
  const options = Array.isArray(card.options)
    ? card.options.map(option => repair.options[option?.id]
      ? { ...option, flows: repair.options[option.id].map(edge => ({ ...edge })) }
      : option)
    : card.options;
  return { ...card, nodes, options };
}
