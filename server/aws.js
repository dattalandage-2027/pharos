// Loaded only for the AWS view. The SDK reads temporary EKS Pod Identity credentials.
let cache = null;
let cacheUntil = 0;
export async function awsInventory() {
  if (cache && Date.now() < cacheUntil) return cache;
  const result = await loadInventory();
  cache = result;
  cacheUntil = Date.now() + 15 * 60 * 1000;
  return result;
}
async function loadInventory() {
  if (!process.env.AWS_CONTAINER_CREDENTIALS_FULL_URI && !process.env.AWS_PROFILE) throw new Error('PHAROS AWS Pod Identity is not associated');
  const [{ CostExplorerClient, GetCostAndUsageCommand }, { EC2Client, DescribeVolumesCommand }, { S3Client, ListBucketsCommand }] = await Promise.all([
    import('@aws-sdk/client-cost-explorer'), import('@aws-sdk/client-ec2'), import('@aws-sdk/client-s3')
  ]);
  const end = new Date();
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  const period = { Start: start.toISOString().slice(0,10), End: new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()+1)).toISOString().slice(0,10) };
  const ce = new CostExplorerClient({ region: 'us-east-1' });
  const ec2 = new EC2Client({ region: 'ap-south-1' });
  const s3 = new S3Client({ region: 'ap-south-1' });
  const tasks = {
    spend: () => ce.send(new GetCostAndUsageCommand({ TimePeriod: period, Granularity: 'DAILY', Metrics: ['UnblendedCost'] })),
    services: () => ce.send(new GetCostAndUsageCommand({ TimePeriod: period, Granularity: 'MONTHLY', Metrics: ['UnblendedCost'], GroupBy: [{ Type: 'DIMENSION', Key: 'SERVICE' }] })),
    volumes: () => ec2.send(new DescribeVolumesCommand({ MaxResults: 100 })),
    buckets: () => s3.send(new ListBucketsCommand({}))
  };
  return Object.fromEntries(await Promise.all(Object.entries(tasks).map(async ([name, task]) => {
    try { return [name, { ok: true, data: await task() }]; } catch (e) { return [name, { ok: false, error: e.message }]; }
  })));
}
