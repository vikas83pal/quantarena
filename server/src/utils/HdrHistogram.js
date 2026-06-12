/**
 * HdrHistogram — High Dynamic Range Histogram for latency tracking.
 * 
 * Implements a simplified HDR histogram that provides accurate percentile
 * calculations (p50, p90, p99, p99.9) for latency measurements in the
 * microsecond-to-millisecond range. Uses logarithmic bucketing to maintain
 * constant memory usage regardless of sample count.
 */
export class HdrHistogram {
  constructor(minValue = 1, maxValue = 30000, precision = 3) {
    this.minValue = minValue;
    this.maxValue = maxValue;
    this.precision = precision;
    this.totalCount = 0;
    this.minRecorded = Infinity;
    this.maxRecorded = -Infinity;
    this.sum = 0;

    // Logarithmic bucketing: ~4096 buckets covers 1µs to 30s with 3-digit precision
    this.bucketCount = Math.ceil(Math.log2(maxValue / minValue) * Math.pow(10, precision - 1));
    this.counts = new Float64Array(this.bucketCount + 1);
  }

  _getBucketIndex(value) {
    if (value <= this.minValue) return 0;
    if (value >= this.maxValue) return this.bucketCount;
    const idx = Math.floor(Math.log2(value / this.minValue) * Math.pow(10, this.precision - 1));
    return Math.min(idx, this.bucketCount);
  }

  _getValueFromIndex(index) {
    if (index <= 0) return this.minValue;
    return this.minValue * Math.pow(2, index / Math.pow(10, this.precision - 1));
  }

  record(value) {
    const idx = this._getBucketIndex(value);
    this.counts[idx]++;
    this.totalCount++;
    this.sum += value;
    if (value < this.minRecorded) this.minRecorded = value;
    if (value > this.maxRecorded) this.maxRecorded = value;
  }

  getPercentile(percentile) {
    if (this.totalCount === 0) return 0;
    const targetCount = Math.ceil((percentile / 100) * this.totalCount);
    let cumulativeCount = 0;
    for (let i = 0; i <= this.bucketCount; i++) {
      cumulativeCount += this.counts[i];
      if (cumulativeCount >= targetCount) {
        return this._getValueFromIndex(i);
      }
    }
    return this.maxRecorded;
  }

  getMean() {
    return this.totalCount === 0 ? 0 : this.sum / this.totalCount;
  }

  getSnapshot() {
    return {
      count: this.totalCount,
      min: this.minRecorded === Infinity ? 0 : this.minRecorded,
      max: this.maxRecorded === -Infinity ? 0 : this.maxRecorded,
      mean: parseFloat(this.getMean().toFixed(3)),
      p50: parseFloat(this.getPercentile(50).toFixed(3)),
      p90: parseFloat(this.getPercentile(90).toFixed(3)),
      p99: parseFloat(this.getPercentile(99).toFixed(3)),
      p999: parseFloat(this.getPercentile(99.9).toFixed(3)),
    };
  }

  reset() {
    this.counts.fill(0);
    this.totalCount = 0;
    this.minRecorded = Infinity;
    this.maxRecorded = -Infinity;
    this.sum = 0;
  }

  merge(other) {
    for (let i = 0; i <= this.bucketCount && i <= other.bucketCount; i++) {
      this.counts[i] += other.counts[i];
    }
    this.totalCount += other.totalCount;
    this.sum += other.sum;
    this.minRecorded = Math.min(this.minRecorded, other.minRecorded);
    this.maxRecorded = Math.max(this.maxRecorded, other.maxRecorded);
  }
}

export default HdrHistogram;
