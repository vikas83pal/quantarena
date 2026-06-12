terraform {
  required_version = ">= 1.5"
  required_providers {
    google = { source = "hashicorp/google"; version = "~> 5.0" }
  }
}

variable "project_id" { type = string }
variable "region" { type = string; default = "asia-south1" }
variable "cluster_name" { type = string; default = "quantarena-cluster" }

provider "google" {
  project = var.project_id
  region  = var.region
}

# ─── GKE Cluster ─────────────────────────────────────────────────
resource "google_container_cluster" "primary" {
  name     = var.cluster_name
  location = var.region

  remove_default_node_pool = true
  initial_node_count       = 1

  network_policy { enabled = true }
  workload_identity_config { workload_pool = "${var.project_id}.svc.id.goog" }
}

# ─── Gateway Node Pool (Low-latency API) ─────────────────────────
resource "google_container_node_pool" "gateway_pool" {
  name       = "gateway-pool"
  location   = var.region
  cluster    = google_container_cluster.primary.name
  node_count = 2

  node_config {
    machine_type = "e2-standard-4"
    disk_size_gb = 50
    labels       = { role = "gateway" }
    oauth_scopes = ["https://www.googleapis.com/auth/cloud-platform"]
  }

  autoscaling {
    min_node_count = 2
    max_node_count = 5
  }
}

# ─── Load Generator Node Pool (Compute-heavy) ────────────────────
resource "google_container_node_pool" "loadgen_pool" {
  name       = "loadgen-pool"
  location   = var.region
  cluster    = google_container_cluster.primary.name
  node_count = 3

  node_config {
    machine_type = "c2-standard-8"
    disk_size_gb = 50
    labels       = { role = "loadgen" }
    oauth_scopes = ["https://www.googleapis.com/auth/cloud-platform"]
  }

  autoscaling {
    min_node_count = 3
    max_node_count = 20
  }
}

# ─── Redis (Memorystore) ─────────────────────────────────────────
resource "google_redis_instance" "telemetry_cache" {
  name           = "quantarena-redis"
  memory_size_gb = 1
  region         = var.region
  tier           = "STANDARD_HA"
}

output "cluster_endpoint" { value = google_container_cluster.primary.endpoint }
output "redis_host" { value = google_redis_instance.telemetry_cache.host }
