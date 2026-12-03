import { config } from "dotenv";

// Local development uses .env.local. Fall back to .env for CI/production.
config({ path: ".env.local" });
config();
