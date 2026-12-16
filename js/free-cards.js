/* Existing validated card snapshot for free/offline practice. No runtime AI. */
const FREE_CARDS = Object.freeze([
  {
    "id": "api-design-gen-1785309798717",
    "topic": "api-design",
    "difficulty": 4,
    "scenario": "You are designing a REST API for a personalized content feed that serves 20,000 QPS with a p99 latency under 50ms. Each response is approximately 10KB. New content must appear in the feed within 500ms of publication. You must choose a caching strategy that balances latency, consistency, and cost.",
    "nodes": [
      "End User",
      "Cloudflare CDN",
      "NGINX Load Balancer",
      "Java Spring Boot Application",
      "Redis Cluster",
      "PostgreSQL Database",
      "Memcached Cluster",
      "Hazelcast Data Grid"
    ],
    "options": [
      {
        "id": "A",
        "label": "Direct database reads: The API server queries PostgreSQL on every request without caching, relying on its B-tree indexes.",
        "prerequisiteTopics": [
          "database-indexing",
          "query-cost",
          "disk-io-latency"
        ],
        "flows": [
          {
            "from": "Java Spring Boot Application",
            "to": "PostgreSQL Database",
            "verb": "queries per request via B-tree indexes",
            "kind": "sync"
          },
          {
            "from": "PostgreSQL Database",
            "to": "Java Spring Boot Application",
            "verb": "returns feed rows on every request",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "B",
        "label": "Cache-aside with Redis: The API server reads from Redis; on content publication, it updates both Redis and PostgreSQL synchronously.",
        "prerequisiteTopics": [
          "cache-aside",
          "write-through-caching",
          "cache-coherence"
        ],
        "flows": [
          {
            "from": "Java Spring Boot Application",
            "to": "Redis Cluster",
            "verb": "reads cache-aside",
            "kind": "sync"
          },
          {
            "from": "Redis Cluster",
            "to": "Java Spring Boot Application",
            "verb": "returns cached feed on hit",
            "kind": "sync"
          },
          {
            "from": "Java Spring Boot Application",
            "to": "PostgreSQL Database",
            "verb": "queries on cache miss",
            "kind": "sync"
          },
          {
            "from": "PostgreSQL Database",
            "to": "Java Spring Boot Application",
            "verb": "returns rows on cache miss",
            "kind": "sync"
          },
          {
            "from": "Java Spring Boot Application",
            "to": "Redis Cluster",
            "verb": "writes cache on miss",
            "kind": "sync"
          },
          {
            "from": "Java Spring Boot Application",
            "to": "Redis Cluster",
            "verb": "updates cache synchronously on publication",
            "kind": "sync"
          },
          {
            "from": "Java Spring Boot Application",
            "to": "PostgreSQL Database",
            "verb": "updates database synchronously on publication",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "C",
        "label": "Memcached with TTL: The API server caches feed responses in Memcached with a 1-second TTL; updates are written directly to PostgreSQL and asynchronously invalidate the cache.",
        "prerequisiteTopics": [
          "ttl-expiry",
          "asynchronous-invalidation",
          "stale-reads"
        ],
        "flows": [
          {
            "from": "Java Spring Boot Application",
            "to": "Memcached Cluster",
            "verb": "reads feed cached with 1s TTL",
            "kind": "sync"
          },
          {
            "from": "Memcached Cluster",
            "to": "Java Spring Boot Application",
            "verb": "returns cached feed on hit",
            "kind": "sync"
          },
          {
            "from": "Java Spring Boot Application",
            "to": "PostgreSQL Database",
            "verb": "queries feed on cache miss",
            "kind": "sync"
          },
          {
            "from": "PostgreSQL Database",
            "to": "Java Spring Boot Application",
            "verb": "returns feed rows",
            "kind": "sync"
          },
          {
            "from": "Java Spring Boot Application",
            "to": "PostgreSQL Database",
            "verb": "writes updates directly",
            "kind": "sync"
          },
          {
            "from": "PostgreSQL Database",
            "to": "Java Spring Boot Application",
            "verb": "notifies on content update",
            "kind": "callback"
          },
          {
            "from": "Java Spring Boot Application",
            "to": "Memcached Cluster",
            "verb": "invalidates cache asynchronously",
            "kind": "async"
          }
        ]
      },
      {
        "id": "D",
        "label": "In-memory data grid with Hazelcast: All feed data is stored in Hazelcast maps, bypassing PostgreSQL entirely, with replication across nodes.",
        "prerequisiteTopics": [
          "in-memory-storage",
          "replication-cost",
          "data-durability"
        ],
        "flows": [
          {
            "from": "Java Spring Boot Application",
            "to": "Hazelcast Data Grid",
            "verb": "reads feed from replicated maps",
            "kind": "sync"
          },
          {
            "from": "Hazelcast Data Grid",
            "to": "Java Spring Boot Application",
            "verb": "returns feed from memory",
            "kind": "sync"
          },
          {
            "from": "Java Spring Boot Application",
            "to": "Hazelcast Data Grid",
            "verb": "writes new content to maps, bypassing PostgreSQL",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A fails because direct database reads introduce disk I/O and query overhead that cannot meet the 50ms p99 latency target. Option C fails because asynchronous cache invalidation can result in stale reads that exceed the 500ms update window, violating consistency requirements. Option D fails due to the prohibitively high hardware and licensing costs of an in-memory data grid at 20k QPS. Option B succeeds by using Redis as a cache with synchronous writes to PostgreSQL, providing low latency, strong consistency, and reasonable cost.",
    "prerequisiteTopics": [
      "database-indexing",
      "query-cost",
      "disk-io-latency",
      "cache-aside",
      "write-through-caching",
      "cache-coherence",
      "ttl-expiry",
      "asynchronous-invalidation",
      "stale-reads",
      "in-memory-storage",
      "replication-cost",
      "data-durability"
    ],
    "flows": [
      {
        "from": "End User",
        "to": "Cloudflare CDN",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "Cloudflare CDN",
        "to": "NGINX Load Balancer",
        "verb": "forwards requests",
        "kind": "sync"
      },
      {
        "from": "NGINX Load Balancer",
        "to": "Java Spring Boot Application",
        "verb": "routes requests",
        "kind": "sync"
      },
      {
        "from": "Java Spring Boot Application",
        "to": "Redis Cluster",
        "verb": "reads cached feed",
        "kind": "sync"
      },
      {
        "from": "Redis Cluster",
        "to": "Java Spring Boot Application",
        "verb": "serves feed on cache hit",
        "kind": "sync"
      },
      {
        "from": "Java Spring Boot Application",
        "to": "PostgreSQL Database",
        "verb": "queries feed on cache miss",
        "kind": "sync"
      },
      {
        "from": "PostgreSQL Database",
        "to": "Java Spring Boot Application",
        "verb": "returns feed rows",
        "kind": "sync"
      },
      {
        "from": "Java Spring Boot Application",
        "to": "Redis Cluster",
        "verb": "caches response on miss",
        "kind": "sync"
      },
      {
        "from": "Java Spring Boot Application",
        "to": "PostgreSQL Database",
        "verb": "writes new content on publication",
        "kind": "sync"
      },
      {
        "from": "PostgreSQL Database",
        "to": "Java Spring Boot Application",
        "verb": "notifies on content update",
        "kind": "callback"
      }
    ]
  },
  {
    "id": "api-design-gen-1785308031333",
    "topic": "api-design",
    "difficulty": 4,
    "scenario": "Design an API for a real-time news feed that must handle 10,000 QPS with peaks at 20,000 QPS. Each response is 50KB. Latency must be under 100ms. The system must trade off strong consistency for low latency due to high read volume.",
    "nodes": [
      "End User",
      "HAProxy",
      "Node.js",
      "Redis",
      "PostgreSQL",
      "RabbitMQ",
      "Apache + MySQL Server"
    ],
    "options": [
      {
        "id": "A",
        "label": "Use direct PostgreSQL queries for all requests, ensuring strong consistency.",
        "prerequisiteTopics": [
          "database-bottlenecks",
          "disk-io-latency",
          "connection-pooling"
        ],
        "flows": [
          {
            "from": "HAProxy",
            "to": "Node.js",
            "verb": "routes requests",
            "kind": "sync"
          },
          {
            "from": "Node.js",
            "to": "PostgreSQL",
            "verb": "queries directly",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "B",
        "label": "Implement Redis cache with write-through to PostgreSQL and async queue for updates.",
        "prerequisiteTopics": [
          "write-through-caching",
          "asynchronous-updates",
          "cache-coherence"
        ],
        "flows": [
          {
            "from": "HAProxy",
            "to": "Node.js",
            "verb": "routes requests",
            "kind": "sync"
          },
          {
            "from": "Node.js",
            "to": "Redis",
            "verb": "reads cache",
            "kind": "sync"
          },
          {
            "from": "Node.js",
            "to": "PostgreSQL",
            "verb": "writes through",
            "kind": "sync"
          },
          {
            "from": "Node.js",
            "to": "RabbitMQ",
            "verb": "enqueues updates",
            "kind": "async"
          },
          {
            "from": "RabbitMQ",
            "to": "Redis",
            "verb": "refreshes cache",
            "kind": "async"
          }
        ]
      },
      {
        "id": "C",
        "label": "Deploy a monolithic server with Apache and MySQL on a single high-end instance.",
        "prerequisiteTopics": [
          "vertical-scaling",
          "capacity-planning",
          "hardware-cost"
        ],
        "flows": [
          {
            "from": "HAProxy",
            "to": "Apache + MySQL Server",
            "verb": "routes every request to one instance",
            "kind": "sync"
          },
          {
            "from": "Apache + MySQL Server",
            "to": "HAProxy",
            "verb": "returns response",
            "kind": "callback"
          }
        ]
      },
      {
        "id": "D",
        "label": "Use only Redis in-memory cache with no database persistence for maximum speed.",
        "prerequisiteTopics": [
          "in-memory-storage",
          "data-durability",
          "crash-recovery"
        ],
        "flows": [
          {
            "from": "HAProxy",
            "to": "Node.js",
            "verb": "routes requests",
            "kind": "sync"
          },
          {
            "from": "Node.js",
            "to": "Redis",
            "verb": "reads cache",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A fails for latency due to slow disk I/O from direct PostgreSQL queries, causing bottlenecks at high QPS. Option C fails for cost as vertical scaling with a single server is expensive for peak loads. Option D fails for consistency because Redis without persistence loses data on restart. Option B wins by using Redis cache for low latency reads, PostgreSQL for durability, and async updates to balance consistency and performance.",
    "prerequisiteTopics": [
      "database-bottlenecks",
      "disk-io-latency",
      "connection-pooling",
      "write-through-caching",
      "asynchronous-updates",
      "cache-coherence",
      "vertical-scaling",
      "capacity-planning",
      "hardware-cost",
      "in-memory-storage",
      "data-durability",
      "crash-recovery"
    ],
    "flows": [
      {
        "from": "End User",
        "to": "HAProxy",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "HAProxy",
        "to": "Node.js",
        "verb": "routes requests",
        "kind": "sync"
      },
      {
        "from": "Node.js",
        "to": "Redis",
        "verb": "queries cache",
        "kind": "sync"
      },
      {
        "from": "Redis",
        "to": "PostgreSQL",
        "verb": "loads on miss",
        "kind": "callback"
      },
      {
        "from": "Node.js",
        "to": "PostgreSQL",
        "verb": "writes through",
        "kind": "sync"
      },
      {
        "from": "Node.js",
        "to": "RabbitMQ",
        "verb": "enqueues updates",
        "kind": "async"
      },
      {
        "from": "RabbitMQ",
        "to": "Redis",
        "verb": "refreshes cache",
        "kind": "async"
      }
    ]
  },
  {
    "id": "caching-gen-1785366879678",
    "topic": "caching",
    "difficulty": 5,
    "prerequisiteTopics": [
      "cdn-caching",
      "cache-invalidation",
      "content-freshness",
      "cache-aside",
      "cache-eviction",
      "aggregation-latency",
      "read-replication",
      "replication-lag",
      "connection-pooling",
      "write-through-caching",
      "write-latency",
      "cache-coherence"
    ],
    "scenario": "Design a caching layer for a social media feed API. The API handles 5,000 QPS for feed reads. Each feed request aggregates 50 posts from a database of 100 million posts, and the database response time is 150ms. The latency requirement is under 50ms. The trade-off is between serving slightly stale cached data to reduce latency and the high cost of scaling the database to meet latency demands.",
    "nodes": [
      "End User",
      "MySQL Cluster",
      "Redis Cache",
      "HAProxy Load Balancer",
      "Node.js Application Server",
      "AWS CloudFront CDN"
    ],
    "options": [
      {
        "id": "A",
        "label": "Use a global CDN (CloudFront) to cache full feed responses with a long TTL (10 minutes). No backend cache.",
        "prerequisiteTopics": [
          "cdn-caching",
          "cache-invalidation",
          "content-freshness"
        ],
        "flows": [
          {
            "from": "AWS CloudFront CDN",
            "to": "HAProxy Load Balancer",
            "verb": "forwards cache-miss feed requests",
            "kind": "sync"
          },
          {
            "from": "HAProxy Load Balancer",
            "to": "Node.js Application Server",
            "verb": "routes feed requests",
            "kind": "sync"
          },
          {
            "from": "Node.js Application Server",
            "to": "MySQL Cluster",
            "verb": "queries 50 posts on every miss",
            "kind": "sync"
          },
          {
            "from": "MySQL Cluster",
            "to": "Node.js Application Server",
            "verb": "returns 50 posts",
            "kind": "callback"
          },
          {
            "from": "Node.js Application Server",
            "to": "HAProxy Load Balancer",
            "verb": "returns full feed response",
            "kind": "sync"
          },
          {
            "from": "HAProxy Load Balancer",
            "to": "AWS CloudFront CDN",
            "verb": "delivers full feed for edge caching",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "B",
        "label": "Use a Redis cluster for cache-aside caching with a short TTL of 60 seconds. Cache individual posts and aggregate in the app server.",
        "prerequisiteTopics": [
          "cache-aside",
          "cache-eviction",
          "aggregation-latency"
        ],
        "flows": [
          {
            "from": "HAProxy Load Balancer",
            "to": "Node.js Application Server",
            "verb": "routes feed requests",
            "kind": "sync"
          },
          {
            "from": "Node.js Application Server",
            "to": "Redis Cache",
            "verb": "queries each post",
            "kind": "sync"
          },
          {
            "from": "Redis Cache",
            "to": "Node.js Application Server",
            "verb": "returns cached post on hit",
            "kind": "sync"
          },
          {
            "from": "Node.js Application Server",
            "to": "MySQL Cluster",
            "verb": "queries post on cache miss",
            "kind": "sync"
          },
          {
            "from": "MySQL Cluster",
            "to": "Node.js Application Server",
            "verb": "returns post",
            "kind": "callback"
          },
          {
            "from": "Node.js Application Server",
            "to": "Redis Cache",
            "verb": "caches post with 60s TTL",
            "kind": "sync"
          },
          {
            "from": "Node.js Application Server",
            "to": "HAProxy Load Balancer",
            "verb": "returns aggregated feed",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "C",
        "label": "Scale the MySQL cluster with multiple read replicas to handle 5,000 QPS and use connection pooling.",
        "prerequisiteTopics": [
          "read-replication",
          "replication-lag",
          "connection-pooling"
        ],
        "flows": [
          {
            "from": "HAProxy Load Balancer",
            "to": "Node.js Application Server",
            "verb": "routes feed requests",
            "kind": "sync"
          },
          {
            "from": "Node.js Application Server",
            "to": "MySQL Cluster",
            "verb": "queries posts via pooled connections across read replicas",
            "kind": "sync"
          },
          {
            "from": "MySQL Cluster",
            "to": "Node.js Application Server",
            "verb": "returns 50 posts from replicas",
            "kind": "callback"
          },
          {
            "from": "Node.js Application Server",
            "to": "HAProxy Load Balancer",
            "verb": "returns aggregated feed",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "D",
        "label": "Use a write-through cache where every new post immediately updates the cache before responding to the client.",
        "prerequisiteTopics": [
          "write-through-caching",
          "write-latency",
          "cache-coherence"
        ],
        "flows": [
          {
            "from": "Node.js Application Server",
            "to": "MySQL Cluster",
            "verb": "writes new post",
            "kind": "sync"
          },
          {
            "from": "MySQL Cluster",
            "to": "Node.js Application Server",
            "verb": "acks post write",
            "kind": "callback"
          },
          {
            "from": "Node.js Application Server",
            "to": "Redis Cache",
            "verb": "writes post through to cache",
            "kind": "sync"
          },
          {
            "from": "Redis Cache",
            "to": "Node.js Application Server",
            "verb": "acks cache write",
            "kind": "sync"
          },
          {
            "from": "Node.js Application Server",
            "to": "Redis Cache",
            "verb": "reads cached posts for feed",
            "kind": "sync"
          },
          {
            "from": "Redis Cache",
            "to": "Node.js Application Server",
            "verb": "returns posts",
            "kind": "sync"
          },
          {
            "from": "Node.js Application Server",
            "to": "MySQL Cluster",
            "verb": "queries posts on cache miss",
            "kind": "sync"
          },
          {
            "from": "Node.js Application Server",
            "to": "HAProxy Load Balancer",
            "verb": "returns aggregated feed",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A fails because a CDN cannot efficiently invalidate individual user feeds; long TTL leads to stale data, and high QPS of dynamic content makes CDN costly. Option C fails because even with replicas, the complex aggregation query takes >150ms, failing the latency requirement, and scaling replicas is expensive. Option D fails because write-through adds latency to every write operation, which may be unacceptable for a write-heavy social platform; also writes are more frequent than expected. Option B succeeds because cache-aside with a short TTL reduces database load and latency under 50ms for reads, while accepting minimal staleness within the TTL, which is acceptable for social feeds.",
    "flows": [
      {
        "from": "End User",
        "to": "AWS CloudFront CDN",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "AWS CloudFront CDN",
        "to": "HAProxy Load Balancer",
        "verb": "forwards cache-miss feed requests",
        "kind": "sync"
      },
      {
        "from": "HAProxy Load Balancer",
        "to": "Node.js Application Server",
        "verb": "routes feed requests",
        "kind": "sync"
      },
      {
        "from": "Node.js Application Server",
        "to": "Redis Cache",
        "verb": "queries cached feed",
        "kind": "sync"
      },
      {
        "from": "Redis Cache",
        "to": "Node.js Application Server",
        "verb": "returns cached feed on hit",
        "kind": "sync"
      },
      {
        "from": "Node.js Application Server",
        "to": "MySQL Cluster",
        "verb": "queries 50 posts on cache miss",
        "kind": "sync"
      },
      {
        "from": "MySQL Cluster",
        "to": "Node.js Application Server",
        "verb": "returns 50 posts for aggregation",
        "kind": "callback"
      },
      {
        "from": "Node.js Application Server",
        "to": "AWS CloudFront CDN",
        "verb": "invalidates feed cache on updates",
        "kind": "async"
      }
    ]
  },
  {
    "id": "caching-gen-1785308045999",
    "topic": "caching",
    "difficulty": 5,
    "scenario": "Your team is designing a caching layer for a social media feed system serving 10,000 requests per second (p99 < 200ms). Each feed is 50KB and generated from the latest posts from friends. There are 2,000 write requests per second for new posts. The feed must show recent content, and stale data is acceptable for up to 5 seconds. Your chief concern is minimizing caching infrastructure costs while meeting latency and freshness requirements.",
    "nodes": [
      "End User",
      "HAProxy Load Balancer",
      "Express.js Web Servers",
      "Redis Cluster",
      "PostgreSQL Database",
      "Apache Kafka"
    ],
    "options": [
      {
        "id": "A",
        "label": "Write-through cache: new posts immediately update Redis before DB.",
        "prerequisiteTopics": [
          "write-through-caching",
          "write-latency",
          "cache-coherence"
        ],
        "flows": [
          {
            "from": "Express.js Web Servers",
            "to": "Redis Cluster",
            "verb": "writes new post immediately",
            "kind": "sync"
          },
          {
            "from": "Express.js Web Servers",
            "to": "PostgreSQL Database",
            "verb": "persists post after Redis write",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "B",
        "label": "Write-behind cache: posts are written to Kafka and asynchronously update Redis.",
        "prerequisiteTopics": [
          "write-behind-caching",
          "asynchronous-processing",
          "eventual-consistency"
        ],
        "flows": [
          {
            "from": "Express.js Web Servers",
            "to": "Apache Kafka",
            "verb": "publishes new posts",
            "kind": "async"
          },
          {
            "from": "Apache Kafka",
            "to": "Redis Cluster",
            "verb": "delivers posts for async cache update",
            "kind": "async"
          }
        ]
      },
      {
        "id": "C",
        "label": "Long TTL cache: feeds cached for 30 seconds, no invalidation on writes.",
        "prerequisiteTopics": [
          "ttl-expiry",
          "stale-reads",
          "content-freshness"
        ],
        "flows": [
          {
            "from": "Express.js Web Servers",
            "to": "Redis Cluster",
            "verb": "loads cached feed (30s TTL)",
            "kind": "sync"
          },
          {
            "from": "Express.js Web Servers",
            "to": "PostgreSQL Database",
            "verb": "queries posts on cache miss",
            "kind": "sync"
          },
          {
            "from": "Express.js Web Servers",
            "to": "Redis Cluster",
            "verb": "caches feed with long TTL",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "D",
        "label": "Massive Redis cluster: store all feeds with 100% hit rate, multiple replicas.",
        "prerequisiteTopics": [
          "cache-hit-ratio",
          "replication-cost",
          "over-provisioning"
        ],
        "flows": [
          {
            "from": "Express.js Web Servers",
            "to": "Redis Cluster",
            "verb": "reads all feeds (100% hit rate)",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A (write-through) fails because synchronous cache updates block writes, increasing p99 latency beyond the 200ms goal during write bursts. Option C (long TTL) violates the 5-second freshness constraint, serving stale feeds and degrading user experience. Option D (over-provisioning) uses too many nodes, incurring high infrastructure costs. Option B (write-behind with Kafka) decouples writes from reads, enabling low read latency and high write throughput while staying within budget. Its 5-second TTL meets freshness requirements, and the asynchronous update avoids write-time bottlenecks.",
    "prerequisiteTopics": [
      "write-through-caching",
      "write-latency",
      "cache-coherence",
      "write-behind-caching",
      "asynchronous-processing",
      "eventual-consistency",
      "ttl-expiry",
      "stale-reads",
      "content-freshness",
      "cache-hit-ratio",
      "replication-cost",
      "over-provisioning"
    ],
    "flows": [
      {
        "from": "End User",
        "to": "HAProxy Load Balancer",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "HAProxy Load Balancer",
        "to": "Express.js Web Servers",
        "verb": "load balances requests",
        "kind": "sync"
      },
      {
        "from": "Express.js Web Servers",
        "to": "Redis Cluster",
        "verb": "loads feed on cache hit",
        "kind": "sync"
      },
      {
        "from": "Express.js Web Servers",
        "to": "PostgreSQL Database",
        "verb": "queries posts on cache miss",
        "kind": "sync"
      },
      {
        "from": "Express.js Web Servers",
        "to": "Redis Cluster",
        "verb": "caches generated feed",
        "kind": "sync"
      },
      {
        "from": "Express.js Web Servers",
        "to": "Apache Kafka",
        "verb": "publishes new posts",
        "kind": "async"
      }
    ]
  },
  {
    "id": "consensus-gen-1785308144285",
    "topic": "consensus",
    "difficulty": 5,
    "scenario": "Design the consensus layer for a distributed payment system that must process 20,000 transactions per second with p99 latency under 50ms. Each transaction is 2KB and requires strict serializability. The system operates across three data centers within a region (max RTT 10ms). You must choose a consensus protocol that balances performance and strong consistency.",
    "nodes": [
      "End User",
      "Payment SDK (GRPC client)",
      "Load Balancer (Envoy)",
      "Consensus Cluster (etcd/Raft)",
      "State Machine (RocksDB)",
      "Observability (Prometheus/Grafana)"
    ],
    "options": [
      {
        "id": "A",
        "label": "Classic Paxos with strict quorum across all data centers (5 nodes)",
        "prerequisiteTopics": [
          "multi-phase-consensus",
          "quorum-commit",
          "cross-datacenter-latency"
        ],
        "flows": [
          {
            "from": "Consensus Cluster (etcd/Raft)",
            "to": "State Machine (RocksDB)",
            "verb": "applies only after cross-DC quorum",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "B",
        "label": "Raft with leader in one DC, batching, and pipeline replication",
        "prerequisiteTopics": [
          "leader-election",
          "log-replication",
          "write-batching"
        ],
        "flows": [
          {
            "from": "Load Balancer (Envoy)",
            "to": "Consensus Cluster (etcd/Raft)",
            "verb": "routes all writes to leader DC",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "C",
        "label": "DynamoDB-style eventual consistency with conflict resolution",
        "prerequisiteTopics": [
          "eventual-consistency",
          "conflict-resolution",
          "serializability"
        ],
        "flows": [
          {
            "from": "Payment SDK (GRPC client)",
            "to": "State Machine (RocksDB)",
            "verb": "reads and writes directly",
            "kind": "sync"
          },
          {
            "from": "State Machine (RocksDB)",
            "to": "Payment SDK (GRPC client)",
            "verb": "returns with conflict resolution",
            "kind": "callback"
          }
        ]
      },
      {
        "id": "D",
        "label": "Byzantine Fault Tolerant (PBFT) with all nodes participating in each round",
        "prerequisiteTopics": [
          "byzantine-fault-tolerance",
          "message-complexity",
          "replica-requirements"
        ],
        "flows": [
          {
            "from": "Consensus Cluster (etcd/Raft)",
            "to": "Payment SDK (GRPC client)",
            "verb": "acks after 2f+1 replies",
            "kind": "callback"
          },
          {
            "from": "Consensus Cluster (etcd/Raft)",
            "to": "State Machine (RocksDB)",
            "verb": "applies per-replica on commit",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A fails due to high latency: Classic Paxos requires multiple phases (2 round trips) per consensus, and with cross-DC RTT of 10ms, it cannot meet 50ms p99 for high throughput. Option C fails consistency: eventual consistency does not guarantee strict serializability, violating correctness for financial transactions. Option D fails cost and performance: PBFT incurs high computational overhead (O(n²) messages) and requires 3f+1 replicas, leading to latency and resource waste beyond necessary. Option B succeeds because Raft with leader leases reduces round trips: a strong leader in one DC can batch writes and pipeline replication to followers, achieving low latency (<10ms replications within same DC) while maintaining strong linearizability. Batching amortizes overhead, and leader leases enable fast reads without extra consensus rounds.",
    "prerequisiteTopics": [
      "multi-phase-consensus",
      "quorum-commit",
      "cross-datacenter-latency",
      "leader-election",
      "log-replication",
      "write-batching",
      "eventual-consistency",
      "conflict-resolution",
      "serializability",
      "byzantine-fault-tolerance",
      "message-complexity",
      "replica-requirements"
    ],
    "flows": [
      {
        "from": "End User",
        "to": "Payment SDK (GRPC client)",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "Payment SDK (GRPC client)",
        "to": "Load Balancer (Envoy)",
        "verb": "requests",
        "kind": "sync"
      },
      {
        "from": "Load Balancer (Envoy)",
        "to": "Consensus Cluster (etcd/Raft)",
        "verb": "routes write proposal",
        "kind": "sync"
      },
      {
        "from": "Consensus Cluster (etcd/Raft)",
        "to": "State Machine (RocksDB)",
        "verb": "applies committed log entries",
        "kind": "sync"
      },
      {
        "from": "State Machine (RocksDB)",
        "to": "Consensus Cluster (etcd/Raft)",
        "verb": "returns result",
        "kind": "sync"
      },
      {
        "from": "Consensus Cluster (etcd/Raft)",
        "to": "Payment SDK (GRPC client)",
        "verb": "acks",
        "kind": "callback"
      },
      {
        "from": "Consensus Cluster (etcd/Raft)",
        "to": "Observability (Prometheus/Grafana)",
        "verb": "publishes metrics",
        "kind": "async"
      }
    ]
  },
  {
    "id": "databases-gen-1785307992817",
    "topic": "databases",
    "difficulty": 5,
    "scenario": "Design the database layer for a ride-sharing platform with 10 million daily active users and 10,000 ride requests per second. Each request requires reading and updating driver locations (500 bytes) and trip status (2KB) with P99 read latency under 100ms and strong consistency to prevent double-booking. The active dataset is 500GB. The team must choose a database solution that can handle this load reliably and cost-effectively.",
    "nodes": [
      "End User",
      "Load Balancer (HAProxy)",
      "API Server (Node.js)",
      "Database (CockroachDB)",
      "Cache (Redis Cluster)",
      "Monitoring (Prometheus)",
      "MySQL Primary + Read Replicas",
      "MongoDB Sharded Cluster",
      "Amazon DynamoDB + DAX"
    ],
    "options": [
      {
        "id": "A",
        "label": "Single MySQL master with read replicas and sharding at application layer",
        "prerequisiteTopics": [
          "read-replication",
          "replication-lag",
          "write-bottlenecks"
        ],
        "flows": [
          {
            "from": "API Server (Node.js)",
            "to": "MySQL Primary + Read Replicas",
            "verb": "writes to app-sharded primary",
            "kind": "sync"
          },
          {
            "from": "API Server (Node.js)",
            "to": "MySQL Primary + Read Replicas",
            "verb": "reads from read replicas",
            "kind": "sync"
          },
          {
            "from": "MySQL Primary + Read Replicas",
            "to": "API Server (Node.js)",
            "verb": "returns possibly lagging rows",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "B",
        "label": "Geo-distributed CockroachDB cluster with strong consistency",
        "prerequisiteTopics": [
          "distributed-transactions",
          "linearizability",
          "geo-replication"
        ],
        "flows": [
          {
            "from": "API Server (Node.js)",
            "to": "Database (CockroachDB)",
            "verb": "queries with strong consistency",
            "kind": "sync"
          },
          {
            "from": "API Server (Node.js)",
            "to": "Database (CockroachDB)",
            "verb": "updates with strong consistency",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "C",
        "label": "MongoDB cluster with eventual consistency and sharding",
        "prerequisiteTopics": [
          "eventual-consistency",
          "data-sharding",
          "write-conflicts"
        ],
        "flows": [
          {
            "from": "API Server (Node.js)",
            "to": "MongoDB Sharded Cluster",
            "verb": "writes to shards",
            "kind": "sync"
          },
          {
            "from": "API Server (Node.js)",
            "to": "MongoDB Sharded Cluster",
            "verb": "reads eventually consistent data",
            "kind": "async"
          },
          {
            "from": "MongoDB Sharded Cluster",
            "to": "API Server (Node.js)",
            "verb": "returns possibly stale documents",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "D",
        "label": "Amazon DynamoDB with DAX cache and strong consistency",
        "prerequisiteTopics": [
          "provisioned-capacity",
          "capacity-cost",
          "strong-consistency"
        ],
        "flows": [
          {
            "from": "API Server (Node.js)",
            "to": "Amazon DynamoDB + DAX",
            "verb": "reads through DAX cache",
            "kind": "sync"
          },
          {
            "from": "API Server (Node.js)",
            "to": "Amazon DynamoDB + DAX",
            "verb": "writes with strong consistency",
            "kind": "sync"
          },
          {
            "from": "Amazon DynamoDB + DAX",
            "to": "API Server (Node.js)",
            "verb": "returns items",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A fails due to write latency and bottleneck: a single MySQL master cannot sustain 10K writes/sec, and application sharding adds complexity without native support. Option C fails due to consistency: eventual consistency can lead to double-booking and stale reads in ride-matching. Option D fails due to cost: DynamoDB with strong consistency at this throughput requires high provisioned capacity and DAX, becoming prohibitively expensive. Option B wins because CockroachDB offers linearizable consistency, automatic horizontal scaling, and geo-distribution, keeping latency low while handling write throughput cost-effectively by adding nodes.",
    "prerequisiteTopics": [
      "read-replication",
      "replication-lag",
      "write-bottlenecks",
      "distributed-transactions",
      "linearizability",
      "geo-replication",
      "eventual-consistency",
      "data-sharding",
      "write-conflicts",
      "provisioned-capacity",
      "capacity-cost",
      "strong-consistency"
    ],
    "flows": [
      {
        "from": "End User",
        "to": "Load Balancer (HAProxy)",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "Load Balancer (HAProxy)",
        "to": "API Server (Node.js)",
        "verb": "routes request",
        "kind": "sync"
      },
      {
        "from": "API Server (Node.js)",
        "to": "Database (CockroachDB)",
        "verb": "queries driver locations",
        "kind": "sync"
      },
      {
        "from": "API Server (Node.js)",
        "to": "Database (CockroachDB)",
        "verb": "updates trip status",
        "kind": "sync"
      },
      {
        "from": "API Server (Node.js)",
        "to": "Cache (Redis Cluster)",
        "verb": "caches driver locations",
        "kind": "sync"
      },
      {
        "from": "Cache (Redis Cluster)",
        "to": "API Server (Node.js)",
        "verb": "serves driver locations on cache hit",
        "kind": "sync"
      },
      {
        "from": "Monitoring (Prometheus)",
        "to": "API Server (Node.js)",
        "verb": "scrapes metrics",
        "kind": "async"
      },
      {
        "from": "Monitoring (Prometheus)",
        "to": "Database (CockroachDB)",
        "verb": "scrapes metrics",
        "kind": "async"
      }
    ]
  },
  {
    "id": "databases-gen-1785311496718",
    "topic": "databases",
    "difficulty": 5,
    "prerequisiteTopics": [
      "read-replication",
      "replication-lag",
      "read-after-write-consistency",
      "tunable-consistency",
      "local-quorum",
      "hot-key-caching",
      "vertical-scaling",
      "connection-pooling",
      "queueing-latency",
      "multi-master-replication",
      "write-conflicts",
      "conflict-resolution"
    ],
    "scenario": "Design a database backend for a social media feed service that handles 1M QPS reads, 10K QPS writes (post creation), with p99 latency <20ms. Total data size is 10TB growing 1TB/month. The service requires strong consistency for read-after-write for user's own posts but can tolerate eventual consistency for others.",
    "nodes": [
      "End User",
      "Nginx Load Balancer",
      "Redis Cache Cluster",
      "Cassandra Cluster",
      "Application Server",
      "Prometheus Monitoring",
      "PostgreSQL Primary + Read Replicas",
      "Vertically Scaled PostgreSQL",
      "Multi-master MySQL + Proxy"
    ],
    "options": [
      {
        "id": "A",
        "label": "Single PostgreSQL instance with read replicas, using ephemeral caching",
        "prerequisiteTopics": [
          "read-replication",
          "replication-lag",
          "read-after-write-consistency"
        ],
        "flows": [
          {
            "from": "Application Server",
            "to": "PostgreSQL Primary + Read Replicas",
            "verb": "writes posts to the single primary",
            "kind": "sync"
          },
          {
            "from": "Application Server",
            "to": "PostgreSQL Primary + Read Replicas",
            "verb": "reads feeds from replicas",
            "kind": "sync"
          },
          {
            "from": "PostgreSQL Primary + Read Replicas",
            "to": "Application Server",
            "verb": "returns rows",
            "kind": "sync"
          },
          {
            "from": "Application Server",
            "to": "Redis Cache Cluster",
            "verb": "caches feeds ephemerally",
            "kind": "async"
          }
        ]
      },
      {
        "id": "B",
        "label": "Distributed Cassandra cluster with local quorum consistency and a Redis cache for hot keys",
        "prerequisiteTopics": [
          "tunable-consistency",
          "local-quorum",
          "hot-key-caching"
        ],
        "flows": [
          {
            "from": "Application Server",
            "to": "Cassandra Cluster",
            "verb": "writes posts with LOCAL_QUORUM consistency to",
            "kind": "sync"
          },
          {
            "from": "Cassandra Cluster",
            "to": "Application Server",
            "verb": "acks quorum write to",
            "kind": "async"
          },
          {
            "from": "Application Server",
            "to": "Redis Cache Cluster",
            "verb": "queries hot keys in",
            "kind": "sync"
          },
          {
            "from": "Redis Cache Cluster",
            "to": "Application Server",
            "verb": "returns cached feed on hit to",
            "kind": "sync"
          },
          {
            "from": "Application Server",
            "to": "Cassandra Cluster",
            "verb": "loads on miss from",
            "kind": "sync"
          },
          {
            "from": "Cassandra Cluster",
            "to": "Application Server",
            "verb": "returns feed rows to",
            "kind": "sync"
          },
          {
            "from": "Application Server",
            "to": "Redis Cache Cluster",
            "verb": "caches hot keys in",
            "kind": "async"
          }
        ]
      },
      {
        "id": "C",
        "label": "Vertically scaled PostgreSQL with connection pooling and in-memory query cache",
        "prerequisiteTopics": [
          "vertical-scaling",
          "connection-pooling",
          "queueing-latency"
        ],
        "flows": [
          {
            "from": "Application Server",
            "to": "Vertically Scaled PostgreSQL",
            "verb": "queries through connection pool",
            "kind": "sync"
          },
          {
            "from": "Vertically Scaled PostgreSQL",
            "to": "Application Server",
            "verb": "serves from in-memory query cache",
            "kind": "sync"
          },
          {
            "from": "Application Server",
            "to": "Vertically Scaled PostgreSQL",
            "verb": "writes posts",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "D",
        "label": "Multi-master MySQL setup with global transaction IDs and proxy layer",
        "prerequisiteTopics": [
          "multi-master-replication",
          "write-conflicts",
          "conflict-resolution"
        ],
        "flows": [
          {
            "from": "Application Server",
            "to": "Multi-master MySQL + Proxy",
            "verb": "writes posts to any master via proxy",
            "kind": "sync"
          },
          {
            "from": "Application Server",
            "to": "Multi-master MySQL + Proxy",
            "verb": "reads feeds via proxy",
            "kind": "sync"
          },
          {
            "from": "Multi-master MySQL + Proxy",
            "to": "Application Server",
            "verb": "returns rows",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A fails due to cost: supporting 1M QPS reads with MySQL replicas would require a large number of high-cost instances, and replication lag can cause stale reads. Option C fails due to latency: a single PostgreSQL instance cannot serve 1M QPS within 20ms, causing queueing and timeouts. Option D fails due to consistency: multi-master MySQL introduces write conflicts and requires conflict resolution, which may violate the required read-after-write consistency for own posts. Option B uses Cassandra with tunable consistency (local quorum ensures strong consistency for own posts) and Redis cache to absorb read traffic, providing low latency and linear scalability at a reasonable cost.",
    "flows": [
      {
        "from": "End User",
        "to": "Nginx Load Balancer",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "Nginx Load Balancer",
        "to": "Application Server",
        "verb": "routes requests to",
        "kind": "sync"
      },
      {
        "from": "Application Server",
        "to": "Redis Cache Cluster",
        "verb": "queries cached feed in",
        "kind": "sync"
      },
      {
        "from": "Redis Cache Cluster",
        "to": "Application Server",
        "verb": "returns feed on cache hit to",
        "kind": "sync"
      },
      {
        "from": "Application Server",
        "to": "Cassandra Cluster",
        "verb": "loads feed on cache miss from",
        "kind": "sync"
      },
      {
        "from": "Cassandra Cluster",
        "to": "Application Server",
        "verb": "returns feed rows to",
        "kind": "sync"
      },
      {
        "from": "Application Server",
        "to": "Cassandra Cluster",
        "verb": "inserts new posts into",
        "kind": "sync"
      },
      {
        "from": "Cassandra Cluster",
        "to": "Application Server",
        "verb": "acks write to",
        "kind": "async"
      },
      {
        "from": "Application Server",
        "to": "Redis Cache Cluster",
        "verb": "caches hot feed in",
        "kind": "async"
      },
      {
        "from": "Prometheus Monitoring",
        "to": "Nginx Load Balancer",
        "verb": "scrapes metrics from",
        "kind": "async"
      },
      {
        "from": "Prometheus Monitoring",
        "to": "Application Server",
        "verb": "scrapes metrics from",
        "kind": "async"
      },
      {
        "from": "Prometheus Monitoring",
        "to": "Redis Cache Cluster",
        "verb": "scrapes metrics from",
        "kind": "async"
      },
      {
        "from": "Prometheus Monitoring",
        "to": "Cassandra Cluster",
        "verb": "scrapes metrics from",
        "kind": "async"
      }
    ]
  },
  {
    "id": "observability-gen-1785307943173",
    "topic": "observability",
    "difficulty": 5,
    "scenario": "A Kubernetes-based ridesharing platform handles 10,000 req/s; each request emits 500B of logs and 200B of traces. The SRE team needs to query across services with sub-2s latency for the past 24 hours while minimizing cost. The system includes Istio, NGINX, Kafka, and PostgreSQL.",
    "nodes": [
      "End User",
      "Kubernetes",
      "Istio",
      "NGINX",
      "Kafka",
      "PostgreSQL",
      "Datadog",
      "Prometheus + Thanos, Loki, Jaeger",
      "AWS CloudWatch",
      "Elasticsearch"
    ],
    "options": [
      {
        "id": "A",
        "label": "Ingest all logs and traces into Datadog with full granularity.",
        "prerequisiteTopics": [
          "ingestion-cost",
          "retention-cost",
          "granularity-vs-cost"
        ],
        "flows": [
          {
            "from": "Istio",
            "to": "Datadog",
            "verb": "sends full-granularity traces",
            "kind": "async"
          },
          {
            "from": "NGINX",
            "to": "Datadog",
            "verb": "ships every access log",
            "kind": "async"
          },
          {
            "from": "Kubernetes",
            "to": "Datadog",
            "verb": "ships all service logs and traces",
            "kind": "async"
          }
        ]
      },
      {
        "id": "B",
        "label": "Self-hosted Prometheus + Thanos for metrics, Loki for logs, Jaeger for traces.",
        "prerequisiteTopics": [
          "metrics-aggregation",
          "log-storage",
          "distributed-tracing"
        ],
        "flows": [
          {
            "from": "Prometheus + Thanos, Loki, Jaeger",
            "to": "Istio",
            "verb": "scrapes mesh metrics",
            "kind": "sync"
          },
          {
            "from": "Prometheus + Thanos, Loki, Jaeger",
            "to": "NGINX",
            "verb": "scrapes metrics",
            "kind": "sync"
          },
          {
            "from": "Istio",
            "to": "Prometheus + Thanos, Loki, Jaeger",
            "verb": "exports traces to Jaeger",
            "kind": "async"
          },
          {
            "from": "NGINX",
            "to": "Prometheus + Thanos, Loki, Jaeger",
            "verb": "streams logs to Loki",
            "kind": "async"
          },
          {
            "from": "Kubernetes",
            "to": "Prometheus + Thanos, Loki, Jaeger",
            "verb": "streams service logs to Loki",
            "kind": "async"
          }
        ]
      },
      {
        "id": "C",
        "label": "Use AWS CloudWatch Logs and Metrics with default settings.",
        "prerequisiteTopics": [
          "log-indexing",
          "query-latency",
          "default-config-limits"
        ],
        "flows": [
          {
            "from": "Kubernetes",
            "to": "AWS CloudWatch",
            "verb": "sends default logs and metrics",
            "kind": "async"
          },
          {
            "from": "NGINX",
            "to": "AWS CloudWatch",
            "verb": "sends default access logs",
            "kind": "async"
          }
        ]
      },
      {
        "id": "D",
        "label": "Ship logs to Elasticsearch cluster and use correlation IDs for tracing.",
        "prerequisiteTopics": [
          "log-shipping",
          "correlation-ids",
          "trace-reconstruction"
        ],
        "flows": [
          {
            "from": "NGINX",
            "to": "Istio",
            "verb": "propagates correlation ID to",
            "kind": "callback"
          },
          {
            "from": "Istio",
            "to": "Kubernetes",
            "verb": "propagates correlation ID to",
            "kind": "callback"
          },
          {
            "from": "Kubernetes",
            "to": "Kafka",
            "verb": "ships logs with correlation IDs",
            "kind": "async"
          },
          {
            "from": "Kafka",
            "to": "Elasticsearch",
            "verb": "indexes logs",
            "kind": "async"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A is incorrect because fully managed services like Datadog charge per ingested GB, making it prohibitively expensive at ~$30,000/month for 600 GB/day of logs and traces. Option C relies on CloudWatch which has limited indexing, resulting in query latencies often exceeding 5 seconds, failing the sub-2s requirement. Option D uses a small Elasticsearch cluster that can lose logs under high throughput and lacks built-in distributed tracing, leading to inconsistent observability data. Option B wins by combining Prometheus with Thanos for efficient metric storage, Loki on S3 for cheap log storage, and Jaeger for structured tracing, all self-hosted to balance performance and cost.",
    "prerequisiteTopics": [
      "ingestion-cost",
      "retention-cost",
      "granularity-vs-cost",
      "metrics-aggregation",
      "log-storage",
      "distributed-tracing",
      "log-indexing",
      "query-latency",
      "default-config-limits",
      "log-shipping",
      "correlation-ids",
      "trace-reconstruction"
    ],
    "flows": [
      {
        "from": "End User",
        "to": "NGINX",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "NGINX",
        "to": "Istio",
        "verb": "proxies requests into",
        "kind": "sync"
      },
      {
        "from": "Istio",
        "to": "Kubernetes",
        "verb": "routes traffic to services in",
        "kind": "sync"
      },
      {
        "from": "Kubernetes",
        "to": "PostgreSQL",
        "verb": "queries",
        "kind": "sync"
      },
      {
        "from": "Kubernetes",
        "to": "Kafka",
        "verb": "publishes events to",
        "kind": "async"
      },
      {
        "from": "Kafka",
        "to": "Kubernetes",
        "verb": "delivers events to",
        "kind": "async"
      },
      {
        "from": "Istio",
        "to": "Kafka",
        "verb": "streams telemetry to",
        "kind": "async"
      },
      {
        "from": "Istio",
        "to": "NGINX",
        "verb": "returns response to",
        "kind": "callback"
      }
    ]
  },
  {
    "id": "observability-gen-1785703525081",
    "topic": "observability",
    "difficulty": 5,
    "prerequisiteTopics": [
      "head-based-sampling",
      "trace-context-propagation",
      "kafka-buffering",
      "sampling-bias",
      "span-storage-cost",
      "hot-warm-tiering",
      "trace-id-indexing",
      "metric-cardinality",
      "tail-based-sampling",
      "data-partitioning",
      "probabilistic-sampling",
      "latency-filtering",
      "query-latency",
      "correlation-ids"
    ],
    "scenario": "A microservices checkout platform handles 50k requests/s at p99 100ms. Each request generates ~15 spans, so the tracing pipeline receives 750k spans/s. The team wants 30-day trace retention and sub-second trace queries, but the storage budget is only $10k/month. Design an observability pipeline that balances trace fidelity, query latency, and cost.",
    "nodes": [
      "End User",
      "OpenTelemetry Collector",
      "Apache Kafka",
      "Jaeger",
      "Prometheus",
      "Grafana"
    ],
    "options": [
      {
        "id": "A",
        "label": "Distributed head-based sampling with 1% trace-ID consistent rate, Kafka transport, Jaeger storage, 30-day retention.",
        "prerequisiteTopics": [
          "head-based-sampling",
          "trace-context-propagation",
          "kafka-buffering",
          "sampling-bias"
        ],
        "flows": [
          {
            "from": "OpenTelemetry Collector",
            "to": "Apache Kafka",
            "verb": "publishes",
            "kind": "async"
          },
          {
            "from": "Apache Kafka",
            "to": "Jaeger",
            "verb": "delivers",
            "kind": "async"
          },
          {
            "from": "OpenTelemetry Collector",
            "to": "Prometheus",
            "verb": "exports",
            "kind": "async"
          },
          {
            "from": "Prometheus",
            "to": "Grafana",
            "verb": "serves",
            "kind": "sync"
          },
          {
            "from": "Jaeger",
            "to": "Grafana",
            "verb": "serves",
            "kind": "sync"
          },
          {
            "from": "Grafana",
            "to": "Jaeger",
            "verb": "queries",
            "kind": "sync"
          },
          {
            "from": "Grafana",
            "to": "Prometheus",
            "verb": "queries",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "B",
        "label": "No sampling; ship every span through Kafka to Jaeger with 30-day hot storage and full-fidelity metrics.",
        "prerequisiteTopics": [
          "span-storage-cost",
          "hot-warm-tiering",
          "trace-id-indexing",
          "metric-cardinality"
        ],
        "flows": [
          {
            "from": "OpenTelemetry Collector",
            "to": "Apache Kafka",
            "verb": "publishes",
            "kind": "async"
          },
          {
            "from": "Apache Kafka",
            "to": "Jaeger",
            "verb": "delivers",
            "kind": "async"
          },
          {
            "from": "OpenTelemetry Collector",
            "to": "Prometheus",
            "verb": "exports",
            "kind": "async"
          },
          {
            "from": "Prometheus",
            "to": "Grafana",
            "verb": "serves",
            "kind": "sync"
          },
          {
            "from": "Jaeger",
            "to": "Grafana",
            "verb": "serves",
            "kind": "sync"
          },
          {
            "from": "Grafana",
            "to": "Jaeger",
            "verb": "queries",
            "kind": "sync"
          },
          {
            "from": "Grafana",
            "to": "Prometheus",
            "verb": "queries",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "C",
        "label": "Tail-based sampling at OpenTelemetry Collector with consistent hash by trace ID, error-aware dynamic rate, 7-day hot storage plus derived metrics.",
        "prerequisiteTopics": [
          "tail-based-sampling",
          "data-partitioning",
          "trace-id-indexing",
          "metric-cardinality"
        ],
        "flows": [
          {
            "from": "OpenTelemetry Collector",
            "to": "Apache Kafka",
            "verb": "publishes",
            "kind": "async"
          },
          {
            "from": "Apache Kafka",
            "to": "Jaeger",
            "verb": "delivers",
            "kind": "async"
          },
          {
            "from": "OpenTelemetry Collector",
            "to": "Prometheus",
            "verb": "exports",
            "kind": "async"
          },
          {
            "from": "Prometheus",
            "to": "Grafana",
            "verb": "serves",
            "kind": "sync"
          },
          {
            "from": "Jaeger",
            "to": "Grafana",
            "verb": "serves",
            "kind": "sync"
          },
          {
            "from": "Grafana",
            "to": "Jaeger",
            "verb": "queries",
            "kind": "sync"
          },
          {
            "from": "Grafana",
            "to": "Prometheus",
            "verb": "queries",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "D",
        "label": "Edge/ingest-time probabilistic sampling of last 10% volume and keep only spans >50ms; query traces directly in Jaeger, no derived metrics.",
        "prerequisiteTopics": [
          "probabilistic-sampling",
          "latency-filtering",
          "query-latency",
          "correlation-ids"
        ],
        "flows": [
          {
            "from": "OpenTelemetry Collector",
            "to": "Jaeger",
            "verb": "delivers",
            "kind": "async"
          },
          {
            "from": "Jaeger",
            "to": "Grafana",
            "verb": "serves",
            "kind": "sync"
          },
          {
            "from": "Grafana",
            "to": "Jaeger",
            "verb": "queries",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "C",
    "explanation": "A fails because head-based sampling decides before seeing trace outcomes, so rare p99 error/latency traces are systematically undersampled and trace completeness becomes inconsistent. B stores every span for 30 days, which at 750k spans/s creates multiple PB of storage and blows through the $10k/month budget. D focuses on slow spans and probabilistic edge sampling, which biases the data and forces Jaeger to scan raw spans for query workloads, producing multi-second query latency. C wins because tail-based sampling with consistent hashing keeps complete traces for important events while dynamically adjusting sample rates, and derived Prometheus metrics keep query latency low while 7-day hot storage bounds cost.",
    "flows": [
      {
        "from": "End User",
        "to": "OpenTelemetry Collector",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "OpenTelemetry Collector",
        "to": "Apache Kafka",
        "verb": "publishes",
        "kind": "async"
      },
      {
        "from": "Apache Kafka",
        "to": "Jaeger",
        "verb": "delivers",
        "kind": "async"
      },
      {
        "from": "OpenTelemetry Collector",
        "to": "Prometheus",
        "verb": "exports",
        "kind": "async"
      },
      {
        "from": "Prometheus",
        "to": "Grafana",
        "verb": "serves",
        "kind": "sync"
      },
      {
        "from": "Jaeger",
        "to": "Grafana",
        "verb": "serves",
        "kind": "sync"
      },
      {
        "from": "Grafana",
        "to": "Jaeger",
        "verb": "queries",
        "kind": "sync"
      },
      {
        "from": "Grafana",
        "to": "Prometheus",
        "verb": "queries",
        "kind": "sync"
      }
    ]
  },
  {
    "id": "queues-gen-1785309937957",
    "topic": "queues",
    "difficulty": 5,
    "scenario": "Design a system to process 1,000 orders per second (each 1 KB) with at-least-once delivery and a maximum processing latency of 500 ms. Traffic spikes up to 2,000 QPS are expected. The system must avoid duplicate processing while keeping costs reasonable.",
    "nodes": [
      "End User",
      "NGINX Load Balancer",
      "Order API (Spring Boot)",
      "Queue System",
      "Worker Pool (Python Celery)",
      "Order Database (PostgreSQL)",
      "Redis List",
      "AWS SQS + Dead Letter Queue",
      "Apache Kafka"
    ],
    "options": [
      {
        "id": "A",
        "label": "Use a Redis List as a simple queue with multiple workers polling for new orders.",
        "prerequisiteTopics": [
          "durable-queues",
          "polling-consumers",
          "message-loss"
        ],
        "flows": [
          {
            "from": "Order API (Spring Boot)",
            "to": "Redis List",
            "verb": "pushes order onto list",
            "kind": "sync"
          },
          {
            "from": "Worker Pool (Python Celery)",
            "to": "Redis List",
            "verb": "polls with BRPOP",
            "kind": "sync"
          },
          {
            "from": "Redis List",
            "to": "Worker Pool (Python Celery)",
            "verb": "returns queued order",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "B",
        "label": "Use AWS SQS with a Dead Letter Queue and auto‑scaling workers.",
        "prerequisiteTopics": [
          "dead-letter-queues",
          "auto-scaling-workers",
          "at-least-once-delivery"
        ],
        "flows": [
          {
            "from": "Order API (Spring Boot)",
            "to": "AWS SQS + Dead Letter Queue",
            "verb": "sends order message",
            "kind": "async"
          },
          {
            "from": "AWS SQS + Dead Letter Queue",
            "to": "Worker Pool (Python Celery)",
            "verb": "delivers messages",
            "kind": "async"
          },
          {
            "from": "Worker Pool (Python Celery)",
            "to": "Order Database (PostgreSQL)",
            "verb": "checks idempotency and updates status",
            "kind": "sync"
          },
          {
            "from": "Worker Pool (Python Celery)",
            "to": "AWS SQS + Dead Letter Queue",
            "verb": "acks (deletes) processed message",
            "kind": "sync"
          }
        ]
      },
      {
        "id": "C",
        "label": "Use Apache Kafka with a single consumer group and one topic per order type.",
        "prerequisiteTopics": [
          "consumer-groups",
          "topic-partitioning",
          "tail-latency"
        ],
        "flows": [
          {
            "from": "Order API (Spring Boot)",
            "to": "Apache Kafka",
            "verb": "publishes to a topic per order type",
            "kind": "async"
          },
          {
            "from": "Apache Kafka",
            "to": "Worker Pool (Python Celery)",
            "verb": "delivers to single consumer group",
            "kind": "async"
          }
        ]
      },
      {
        "id": "D",
        "label": "Use a PostgreSQL table as a queue with row‑level locking and a worker checking for new rows.",
        "prerequisiteTopics": [
          "table-as-queue",
          "row-locking",
          "contention-bottlenecks"
        ],
        "flows": [
          {
            "from": "Order API (Spring Boot)",
            "to": "Order Database (PostgreSQL)",
            "verb": "inserts order rows as queue entries",
            "kind": "sync"
          },
          {
            "from": "Worker Pool (Python Celery)",
            "to": "Order Database (PostgreSQL)",
            "verb": "polls for new rows with row-level locking",
            "kind": "sync"
          },
          {
            "from": "Order Database (PostgreSQL)",
            "to": "Worker Pool (Python Celery)",
            "verb": "returns claimed rows",
            "kind": "sync"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A (Redis List) risks losing orders if Redis crashes without persistence, violating at‑least‑once delivery. Option C (Kafka) can achieve at‑least‑once, but its typical tail latency at moderate QPS often exceeds 500 ms, and the cost and complexity of running a Kafka cluster are higher than needed. Option D (PostgreSQL as queue) creates a scalability bottleneck; as traffic spikes, row contention and lock waiting increase latency and cost. Option B (AWS SQS) provides reliable at‑least‑once delivery, built‑in dead letter handling, and auto‑scaling workers can handle spikes without manual intervention, all at a reasonable cost for this workload.",
    "prerequisiteTopics": [
      "durable-queues",
      "polling-consumers",
      "message-loss",
      "dead-letter-queues",
      "auto-scaling-workers",
      "at-least-once-delivery",
      "consumer-groups",
      "topic-partitioning",
      "tail-latency",
      "table-as-queue",
      "row-locking",
      "contention-bottlenecks"
    ],
    "flows": [
      {
        "from": "End User",
        "to": "NGINX Load Balancer",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "NGINX Load Balancer",
        "to": "Order API (Spring Boot)",
        "verb": "forwards requests",
        "kind": "sync"
      },
      {
        "from": "Order API (Spring Boot)",
        "to": "Order Database (PostgreSQL)",
        "verb": "persists order with dedupe key and status",
        "kind": "sync"
      },
      {
        "from": "Order API (Spring Boot)",
        "to": "Queue System",
        "verb": "enqueues order event",
        "kind": "async"
      },
      {
        "from": "Queue System",
        "to": "Worker Pool (Python Celery)",
        "verb": "delivers order event",
        "kind": "async"
      },
      {
        "from": "Worker Pool (Python Celery)",
        "to": "Order Database (PostgreSQL)",
        "verb": "queries idempotency and updates processing status",
        "kind": "sync"
      },
      {
        "from": "Worker Pool (Python Celery)",
        "to": "Order API (Spring Boot)",
        "verb": "reports processing status",
        "kind": "callback"
      }
    ]
  },
  {
    "id": "queues-gen-1785307791427",
    "topic": "queues",
    "difficulty": 5,
    "scenario": "Design a real-time order processing system for a food delivery app handling 10,000 orders/sec (5KB each). The system must deliver orders to restaurants in order per restaurant and ensure no duplicate orders. You have a 2-second SLA. Choose a queuing solution that balances throughput, ordering, and durability.",
    "nodes": [
      "End User",
      "AWS Application Load Balancer",
      "Apache Kafka (with per-restaurant partitions)",
      "Redis (for deduplication cache)",
      "Order Processing Workers (Golang)",
      "PostgreSQL (persistent storage)",
      "RabbitMQ (direct exchange)",
      "Amazon SQS FIFO"
    ],
    "options": [
      {
        "id": "A",
        "label": "Use RabbitMQ with direct exchanges for each restaurant (1 queue per restaurant).",
        "prerequisiteTopics": [
          "queue-per-key",
          "queue-proliferation",
          "management-overhead"
        ],
        "flows": [
          {
            "from": "Order Processing Workers (Golang)",
            "to": "RabbitMQ (direct exchange)",
            "verb": "publishes to per-restaurant queue",
            "kind": "async"
          },
          {
            "from": "RabbitMQ (direct exchange)",
            "to": "Order Processing Workers (Golang)",
            "verb": "delivers from per-restaurant queue",
            "kind": "async"
          }
        ]
      },
      {
        "id": "B",
        "label": "Use Apache Kafka with partitions keyed by restaurant ID, combined with idempotent producers.",
        "prerequisiteTopics": [
          "keyed-partitioning",
          "partition-ordering",
          "idempotent-producers"
        ],
        "flows": [
          {
            "from": "Order Processing Workers (Golang)",
            "to": "Apache Kafka (with per-restaurant partitions)",
            "verb": "publishes idempotently",
            "kind": "async"
          },
          {
            "from": "Apache Kafka (with per-restaurant partitions)",
            "to": "Order Processing Workers (Golang)",
            "verb": "delivers in order per partition",
            "kind": "async"
          }
        ]
      },
      {
        "id": "C",
        "label": "Use Amazon SQS FIFO queues, one per restaurant.",
        "prerequisiteTopics": [
          "fifo-queues",
          "throughput-limits",
          "ordering-guarantees"
        ],
        "flows": [
          {
            "from": "Order Processing Workers (Golang)",
            "to": "Amazon SQS FIFO",
            "verb": "sends to per-restaurant FIFO queue",
            "kind": "async"
          },
          {
            "from": "Amazon SQS FIFO",
            "to": "Order Processing Workers (Golang)",
            "verb": "delivers in FIFO order",
            "kind": "async"
          }
        ]
      },
      {
        "id": "D",
        "label": "Use Redis Pub/Sub with sharding by restaurant ID, and a Redis Cluster for persistence.",
        "prerequisiteTopics": [
          "pub-sub-messaging",
          "message-persistence",
          "at-least-once-delivery"
        ],
        "flows": [
          {
            "from": "Order Processing Workers (Golang)",
            "to": "Redis (for deduplication cache)",
            "verb": "publishes via Pub/Sub",
            "kind": "async"
          },
          {
            "from": "Redis (for deduplication cache)",
            "to": "Order Processing Workers (Golang)",
            "verb": "delivers",
            "kind": "async"
          }
        ]
      }
    ],
    "correct": "B",
    "explanation": "Option A fails because managing thousands of queues in RabbitMQ becomes a bottleneck, increasing latency beyond the SLA due to poor scalability. Option C fails due to cost and throughput limitations: SQS FIFO only supports 300 TPS, requiring many queues and increasing complexity. Option D fails because Redis Pub/Sub does not guarantee message persistence or at-least-once delivery, risking order loss. Option B wins as Kafka provides high throughput (100k+/sec), strict partition-level ordering, and persistence via replication, meeting all requirements.",
    "prerequisiteTopics": [
      "queue-per-key",
      "queue-proliferation",
      "management-overhead",
      "keyed-partitioning",
      "partition-ordering",
      "idempotent-producers",
      "fifo-queues",
      "throughput-limits",
      "ordering-guarantees",
      "pub-sub-messaging",
      "message-persistence",
      "at-least-once-delivery"
    ],
    "flows": [
      {
        "from": "End User",
        "to": "AWS Application Load Balancer",
        "verb": "",
        "kind": "sync"
      },
      {
        "from": "AWS Application Load Balancer",
        "to": "Order Processing Workers (Golang)",
        "verb": "forwards",
        "kind": "sync"
      },
      {
        "from": "Order Processing Workers (Golang)",
        "to": "Redis (for deduplication cache)",
        "verb": "queries",
        "kind": "sync"
      },
      {
        "from": "Redis (for deduplication cache)",
        "to": "Order Processing Workers (Golang)",
        "verb": "returns on miss",
        "kind": "callback"
      },
      {
        "from": "Order Processing Workers (Golang)",
        "to": "Apache Kafka (with per-restaurant partitions)",
        "verb": "publishes",
        "kind": "async"
      },
      {
        "from": "Apache Kafka (with per-restaurant partitions)",
        "to": "Order Processing Workers (Golang)",
        "verb": "delivers in order per partition",
        "kind": "async"
      },
      {
        "from": "Order Processing Workers (Golang)",
        "to": "PostgreSQL (persistent storage)",
        "verb": "persists",
        "kind": "sync"
      }
    ]
  }
]);
