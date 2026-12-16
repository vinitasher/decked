/* Option component coverage for card diagrams.

   Every option label names the technology it relies on ("Memcached with TTL",
   "In-memory data grid with Hazelcast"). The answer diagram can only draw a
   component that is one of the card's nodes, so an option whose technology is
   missing from the node list ends up drawn on some other option's component
   (Memcached edges landing on "Redis Cluster") or not at all.

   This module finds named technologies in option labels and checks them
   against the card's nodes and the option's own flows:
   - every technology a label mentions must be one of the card's nodes;
   - every technology named in the label's headline (the text before the first
     ':') must be wired into that option's own flows.

   Matching uses a curated list of product names, so generic phrases such as
   "load balancer" or "cache" never trigger a false positive, and a name used
   as a style ("DynamoDB-style") is not a component. Pure functions,
   shared by the Pages Function, the local generator, and the cache scripts. */

const TECHNOLOGIES = [
  ['Redis', ['redis']],
  ['Memcached', ['memcached', 'memcache']],
  ['Hazelcast', ['hazelcast']],
  ['Varnish', ['varnish']],
  ['PostgreSQL', ['postgresql', 'postgres']],
  ['MySQL', ['mysql']],
  ['Aurora', ['aurora']],
  ['MongoDB', ['mongodb', 'mongo']],
  ['Cassandra', ['cassandra']],
  ['ScyllaDB', ['scylladb', 'scylla']],
  ['DynamoDB', ['dynamodb']],
  ['CockroachDB', ['cockroachdb', 'cockroach']],
  ['Spanner', ['spanner']],
  ['HBase', ['hbase']],
  ['Bigtable', ['bigtable']],
  ['etcd', ['etcd']],
  ['ZooKeeper', ['zookeeper']],
  ['Consul', ['consul']],
  ['Elasticsearch', ['elasticsearch', 'opensearch']],
  ['ClickHouse', ['clickhouse']],
  ['InfluxDB', ['influxdb']],
  ['Prometheus', ['prometheus']],
  ['Thanos', ['thanos']],
  ['Loki', ['loki']],
  ['Datadog', ['datadog']],
  ['CloudWatch', ['cloudwatch']],
  ['Grafana', ['grafana']],
  ['Jaeger', ['jaeger']],
  ['OpenTelemetry', ['opentelemetry']],
  ['Kafka', ['kafka']],
  ['RabbitMQ', ['rabbitmq']],
  ['SQS', ['sqs']],
  ['SNS', ['sns']],
  ['Kinesis', ['kinesis']],
  ['Google Pub/Sub', ['google pub/sub', 'cloud pub/sub', 'gcp pub/sub']],
  ['NATS', ['nats']],
  ['Pulsar', ['pulsar']],
  ['S3', ['s3']],
  ['HDFS', ['hdfs']],
  ['Ceph', ['ceph']],
  ['MinIO', ['minio']],
  ['Cloudflare', ['cloudflare']],
  ['CloudFront', ['cloudfront']],
  ['Akamai', ['akamai']],
  ['Fastly', ['fastly']],
  ['NGINX', ['nginx']],
  ['HAProxy', ['haproxy']],
  ['Envoy', ['envoy']],
  ['Route 53', ['route 53', 'route53']],
  ['AWS Lambda', ['aws lambda']],
  ['Kubernetes', ['kubernetes']],
  ['Flink', ['flink']],
  ['Spark', ['spark']],
  ['Socket.IO', ['socket.io']],
  ['Auth0', ['auth0']],
  ['Keycloak', ['keycloak']],
  ['HashiCorp Vault', ['hashicorp vault']]
];

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

const MATCHERS = TECHNOLOGIES.map(([name, aliases]) => ({
  name,
  // "DynamoDB-style" or "Kafka-like" describes an approach, not a component.
  pattern: new RegExp(
    `(?<![a-z0-9])(?:${aliases.map(escapeRegExp).join('|')})(?![a-z0-9])(?![-\\s]?(?:style|like)\\b)`,
    'i'
  )
}));

/* Canonical technology names mentioned in a piece of text, in list order. */
export function technologiesIn(text) {
  const value = String(text ?? '');
  if (!value) return [];
  return MATCHERS.filter(matcher => matcher.pattern.test(value)).map(matcher => matcher.name);
}

function headline(label) {
  const value = String(label ?? '');
  const colon = value.indexOf(':');
  return colon === -1 ? '' : value.slice(0, colon);
}

function nodesWith(technology, nodes) {
  return nodes.filter(node => technologiesIn(node).includes(technology));
}

/* Returns one problem per option technology that the diagram cannot show:
   { optionId, technology, reason: 'missing-node' | 'not-wired' }.
   An empty array means every named component has a node of its own and every
   headline component is wired into its option's flows. */
export function optionComponentProblems(card) {
  const nodes = Array.isArray(card?.nodes) ? card.nodes.filter(node => typeof node === 'string') : [];
  const options = Array.isArray(card?.options) ? card.options : [];
  const problems = [];
  for (const option of options) {
    if (!option || typeof option !== 'object') continue;
    const flows = Array.isArray(option.flows) ? option.flows : [];
    const wired = new Set(flows.flatMap(flow => [flow?.from, flow?.to]).filter(Boolean));
    const headlineTechs = new Set(technologiesIn(headline(option.label)));
    for (const technology of technologiesIn(option.label)) {
      const matches = nodesWith(technology, nodes);
      if (!matches.length) {
        problems.push({ optionId: option.id, technology, reason: 'missing-node' });
      } else if (headlineTechs.has(technology) && !matches.some(node => wired.has(node))) {
        problems.push({ optionId: option.id, technology, reason: 'not-wired' });
      }
    }
  }
  return problems;
}

export function describeOptionComponentProblem(problem) {
  return problem.reason === 'missing-node'
    ? `option ${problem.optionId} names ${problem.technology} but no node is ${problem.technology}`
    : `option ${problem.optionId} names ${problem.technology} but its flows never use that node`;
}

export function hasCompleteOptionComponents(card) {
  return optionComponentProblems(card).length === 0;
}
