// Vercel entrypoint for the "server" service.
// Vercel checks that the entrypoint exists before building, and dist/ is only created by
// `npm run build:vercel` (build.mjs). So this committed file re-exports the bundled Express app.
export { default } from './dist/app.mjs';
