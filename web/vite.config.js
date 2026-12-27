export default { server: { proxy: { '/api': process.env.API_URL || 'http://api:4000' } }, esbuild: { jsx: 'automatic' } };
