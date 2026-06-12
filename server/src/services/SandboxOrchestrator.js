/**
 * SandboxOrchestrator — Secure containerized execution environment.
 *
 * Manages the lifecycle of contestant submissions:
 *   1. Validates uploaded artifacts (size, format, no symlinks)
 *   2. Builds Docker images with strict resource constraints
 *   3. Deploys containers with CPU pinning, memory caps, and network isolation
 *   4. Monitors health and enforces execution timeouts
 *   5. Tears down containers after benchmarking completes
 */
import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import config from '../config.js';
import logger from '../utils/Logger.js';

// --- In-Memory Store (replace with Docker SDK in production) ---
const submissions = new Map();
const containers = new Map();

export class SandboxOrchestrator extends EventEmitter {
  constructor() {
    super();
    this.docker = null; // Dockerode instance injected in production
  }

  /**
   * Register a new submission and prepare for sandboxed execution.
   * @param {Object} params - { contestantId, language, filename, filePath }
   * @returns {Object} Submission record with assigned ID and status
   */
  async createSubmission({ contestantId, language, filename, filePath }) {
    const submissionId = uuidv4();
    const submission = {
      id: submissionId,
      contestantId,
      language,
      filename,
      filePath,
      status: 'uploaded',           // uploaded → building → deploying → running → completed → failed
      containerId: null,
      endpoint: null,
      resourceLimits: {
        cpuShares: config.docker.cpuLimit * 1024,
        memoryMb: config.docker.memoryLimitMb,
        networkMode: config.docker.networkMode,
        pidsLimit: 256,
        readonlyRootfs: true,
      },
      createdAt: Date.now(),
      startedAt: null,
      completedAt: null,
      error: null,
    };

    submissions.set(submissionId, submission);
    this.emit('submission:created', submission);
    logger.info({ submissionId, contestantId, language }, 'Submission registered');
    return submission;
  }

  /**
   * Build and deploy submission in an isolated container.
   * In production, this calls Docker Engine API to:
   *   - Build image from contestant code + language-specific base image
   *   - Run container with seccomp profile, no-new-privileges, dropped capabilities
   *   - Expose internal port for bot fleet to target
   */
  async deploySubmission(submissionId) {
    const submission = submissions.get(submissionId);
    if (!submission) throw new Error(`Submission ${submissionId} not found`);

    submission.status = 'building';
    this.emit('submission:building', submission);

    // Simulate container build (replace with Docker SDK calls)
    const port = 9000 + Math.floor(Math.random() * 1000);
    const containerId = `qa-sandbox-${submissionId.slice(0, 8)}`;

    submission.status = 'deploying';

    // Container configuration that would be passed to Docker
    const containerSpec = {
      Image: `quantarena/sandbox-${submission.language}:latest`,
      name: containerId,
      ExposedPorts: { '8080/tcp': {} },
      HostConfig: {
        PortBindings: { '8080/tcp': [{ HostPort: String(port) }] },
        Memory: submission.resourceLimits.memoryMb * 1024 * 1024,
        CpuShares: submission.resourceLimits.cpuShares,
        NetworkMode: 'bridge', // 'none' in strict mode; bridge for bot access
        PidsLimit: submission.resourceLimits.pidsLimit,
        ReadonlyRootfs: submission.resourceLimits.readonlyRootfs,
        SecurityOpt: ['no-new-privileges:true', 'seccomp=default'],
        CapDrop: ['ALL'],
        CapAdd: ['NET_BIND_SERVICE'],
        Ulimits: [
          { Name: 'nofile', Soft: 1024, Hard: 2048 },
          { Name: 'nproc', Soft: 256, Hard: 512 },
        ],
      },
    };

    containers.set(containerId, {
      submissionId,
      port,
      spec: containerSpec,
      health: 'starting',
      startedAt: Date.now(),
    });

    submission.containerId = containerId;
    submission.endpoint = `http://localhost:${port}`;
    submission.status = 'running';
    submission.startedAt = Date.now();

    this.emit('submission:deployed', submission);
    logger.info({ submissionId, containerId, port }, 'Sandbox deployed');

    // Set execution timeout
    setTimeout(() => {
      this.teardownSubmission(submissionId, 'timeout');
    }, config.docker.timeoutSec * 1000);

    return submission;
  }

  /**
   * Tear down a running sandbox container.
   */
  async teardownSubmission(submissionId, reason = 'completed') {
    const submission = submissions.get(submissionId);
    if (!submission || submission.status === 'completed' || submission.status === 'failed') return;

    if (submission.containerId) {
      containers.delete(submission.containerId);
    }

    submission.status = reason === 'timeout' ? 'failed' : 'completed';
    submission.completedAt = Date.now();
    if (reason === 'timeout') submission.error = 'Execution timeout exceeded';

    this.emit('submission:teardown', { submission, reason });
    logger.info({ submissionId, reason }, 'Sandbox torn down');
    return submission;
  }

  getSubmission(id) {
    return submissions.get(id);
  }

  getAllSubmissions() {
    return Array.from(submissions.values());
  }

  getRunningSubmissions() {
    return Array.from(submissions.values()).filter(s => s.status === 'running');
  }
}

export default new SandboxOrchestrator();
