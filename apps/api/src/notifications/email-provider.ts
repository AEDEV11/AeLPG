import { createConnection } from "node:net";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailProvider {
  send(message: EmailMessage): Promise<void>;
}

export class EmailProviderError extends Error {
  constructor(
    readonly failureClass: string,
    readonly retryable: boolean,
  ) {
    super("The configured email relay did not accept the message.");
    this.name = "EmailProviderError";
  }
}

function mailbox(value: string): string {
  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value) || /[\r\n<>]/.test(value)) {
    throw new EmailProviderError("invalid_recipient", false);
  }
  return value;
}

function base64Lines(value: string): string {
  const encoded = Buffer.from(value, "utf8").toString("base64");
  return encoded.match(/.{1,76}/g)?.join("\r\n") ?? "";
}

/** Development-only, unauthenticated SMTP transport for the local Inbucket mail catcher. */
export class LocalSmtpEmailProvider implements EmailProvider {
  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly fromAddress: string,
  ) {
    mailbox(fromAddress);
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error("Local SMTP host and port are required.");
    }
  }

  async send(message: EmailMessage): Promise<void> {
    const to = mailbox(message.to);
    const from = mailbox(this.fromAddress);
    const socket = createConnection({ host: this.host, port: this.port });
    socket.setTimeout(10_000, () => socket.destroy(new Error("smtp_timeout")));
    const reader = createInterface({ input: socket, crlfDelay: Infinity });
    const lines = reader[Symbol.asyncIterator]();
    let accepted = false;

    const connect = new Promise<void>((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("error", reject);
    });

    const write = (value: string) =>
      new Promise<void>((resolve, reject) => {
        socket.write(value, (error) => (error ? reject(error) : resolve()));
      });

    const reply = async (expected: number | number[]): Promise<void> => {
      const allowed = Array.isArray(expected) ? expected : [expected];
      let code: number;
      for (;;) {
        const next = await lines.next();
        if (next.done) throw new Error("smtp_connection_closed");
        const match = /^(\d{3})([ -])/.exec(next.value);
        if (!match) continue;
        code = Number(match[1]);
        if (match[2] === " ") break;
      }
      if (!allowed.includes(code)) {
        throw new EmailProviderError(`smtp_${code}`, code < 500);
      }
    };

    try {
      await connect;
      await reply(220);
      await write("EHLO aelpg.local\r\n");
      await reply(250);
      await write(`MAIL FROM:<${from}>\r\n`);
      await reply(250);
      await write(`RCPT TO:<${to}>\r\n`);
      await reply([250, 251]);
      await write("DATA\r\n");
      await reply(354);

      const boundary = `aelpg-${randomUUID()}`;
      const subject = `=?UTF-8?B?${Buffer.from(message.subject, "utf8").toString("base64")}?=`;
      const body = [
        `From: AeLPG <${from}>`,
        `To: <${to}>`,
        `Subject: ${subject}`,
        "MIME-Version: 1.0",
        `Content-Type: multipart/alternative; boundary="${boundary}"`,
        "",
        `--${boundary}`,
        "Content-Type: text/plain; charset=utf-8",
        "Content-Transfer-Encoding: base64",
        "",
        base64Lines(message.text),
        `--${boundary}`,
        "Content-Type: text/html; charset=utf-8",
        "Content-Transfer-Encoding: base64",
        "",
        base64Lines(message.html),
        `--${boundary}--`,
        ".",
        "",
      ].join("\r\n");
      await write(body);
      await reply(250);
      accepted = true;
      await write("QUIT\r\n");
      await reply(221).catch(() => undefined);
    } catch (error) {
      if (accepted) return;
      if (error instanceof EmailProviderError) throw error;
      const failureClass =
        error instanceof Error && error.message.includes("timeout")
          ? "smtp_timeout"
          : "smtp_connection_error";
      throw new EmailProviderError(failureClass, true);
    } finally {
      reader.close();
      socket.destroy();
    }
  }
}
