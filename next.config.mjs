export default {
  devIndicators: false,
  outputFileTracingRoot: process.cwd(),
  turbopack: { root: process.cwd() },
  outputFileTracingIncludes: { "/api/calls/*/audio": ["./sample.wav"] },
};
