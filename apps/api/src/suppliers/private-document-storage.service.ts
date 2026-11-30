import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { environmentSchema } from "@aelpg/validation";

const BUCKET_NAME = "supplier-compliance";

@Injectable()
export class PrivateDocumentStorageService {
  private readonly client: SupabaseClient | null;

  constructor() {
    const environment = environmentSchema.parse(process.env);
    this.client = environment.SUPABASE_SECRET_KEY
      ? createClient(environment.SUPABASE_URL, environment.SUPABASE_SECRET_KEY, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        })
      : null;
  }

  async upload(storageKey: string, file: Buffer, contentType: string): Promise<void> {
    const client = this.requireClient();
    const { error } = await client.storage.from(BUCKET_NAME).upload(storageKey, file, {
      contentType,
      upsert: false,
      cacheControl: "0",
    });
    if (error) throw new ServiceUnavailableException("Private document storage is unavailable.");
  }

  async download(storageKey: string): Promise<Buffer> {
    const client = this.requireClient();
    const { data, error } = await client.storage.from(BUCKET_NAME).download(storageKey);
    if (error || !data) {
      throw new ServiceUnavailableException("The private compliance document is unavailable.");
    }
    return Buffer.from(await data.arrayBuffer());
  }

  async remove(storageKey: string): Promise<void> {
    const client = this.requireClient();
    const { error } = await client.storage.from(BUCKET_NAME).remove([storageKey]);
    if (error)
      throw new ServiceUnavailableException("Private document cleanup could not be completed.");
  }

  private requireClient(): SupabaseClient {
    if (!this.client) {
      throw new ServiceUnavailableException("Private document storage is not configured.");
    }
    return this.client;
  }
}
