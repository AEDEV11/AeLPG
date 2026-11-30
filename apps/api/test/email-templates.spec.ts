import { renderEmailTemplate } from "../src/notifications/email-templates.js";

describe("notification email templates", () => {
  it("renders a responsive invitation with escaped text and a plain-text alternative", () => {
    const invitation = renderEmailTemplate(
      "staff-invitation",
      {
        supplierName: '<img src=x onerror="alert(1)">',
        branchName: "North & West",
        roleName: "Branch Manager",
        invitationUrl: "https://aelpg.example/invitation#opaque-token",
        expiresAt: "2026-12-07T00:00:00.000Z",
      },
      "staff@example.test",
    );

    expect(invitation.html).toContain('name="viewport"');
    expect(invitation.html).toContain('role="presentation"');
    expect(invitation.html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(invitation.html).not.toContain('<img src=x onerror="alert(1)">');
    expect(invitation.html).toContain("North &amp; West");
    expect(invitation.html).toContain('href="https://aelpg.example/invitation#opaque-token"');
    expect(invitation.text).toContain("Membership is created only after you accept.");
    expect(invitation.text).toContain("https://aelpg.example/invitation#opaque-token");
    expect(invitation.html).not.toMatch(/<img\b|<script\b|tracking.?pixel/i);
  });

  it("escapes notification content and keeps only the supplied internal action", () => {
    const notification = renderEmailTemplate(
      "supplier-application-approved",
      {
        title: "<script>bad()</script>",
        message: "Keep <private note> out of markup.",
        actionUrl: "https://aelpg.example/partner/123",
      },
      "owner@example.test",
    );

    expect(notification.html).toContain("&lt;script&gt;bad()&lt;/script&gt;");
    expect(notification.html).toContain("Keep &lt;private note&gt; out of markup.");
    expect(notification.html).toContain('href="https://aelpg.example/partner/123"');
    expect(notification.html).not.toContain("pixel");
    expect(notification.text).toContain("<script>bad()</script>");
  });
});
