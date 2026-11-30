import dotenv from "dotenv";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

dotenv.config({ path: resolve(process.cwd(), "../../.env") });

const bucketName = "supplier-compliance";
const allowedMimeTypes = ["application/pdf", "image/jpeg", "image/png"];
const maxBytes = 4 * 1024 * 1024;
const supabaseUrl = process.env.SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !secretKey) {
  throw new Error("Local Supabase URL and server-only secret key are required.");
}

const parsedUrl = new URL(supabaseUrl);
if (
  parsedUrl.protocol !== "http:" ||
  !["127.0.0.1", "localhost", "::1"].includes(parsedUrl.hostname)
) {
  throw new Error("Storage provisioning is restricted to the loopback Supabase project.");
}

const client = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});
const { data: existingBuckets, error: listError } = await client.storage.listBuckets();
if (listError) throw new Error("Could not inspect local Storage buckets.");

const existingBucket = existingBuckets.find((bucket) => bucket.name === bucketName);
if (existingBucket?.public) {
  throw new Error("The existing compliance bucket is public; manual operator review is required.");
}

if (!existingBucket) {
  const { error } = await client.storage.createBucket(bucketName, {
    public: false,
    fileSizeLimit: maxBytes,
    allowedMimeTypes,
  });
  if (error) throw new Error("Could not create the local private compliance bucket.");
}

process.stdout.write(
  "Local supplier-compliance Storage bucket is private and configured for 4 MiB PDF/JPEG/PNG files.\n",
);
