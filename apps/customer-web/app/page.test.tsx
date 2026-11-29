import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HomeContent } from "./page";

describe("customer web foundation", () => {
  it("introduces AeLPG without implying that ordering is available", () => {
    render(<HomeContent signedIn={false} />);

    expect(
      screen.getByRole("heading", { name: "Your LPG. Your Location. Delivered." }),
    ).toBeVisible();
    expect(screen.getAllByRole("img", { name: "AeLPG" })).toHaveLength(2);
    expect(
      screen.getByRole("img", {
        name: "Illustration of an AeLPG mobile app, a location pin, and an LPG cylinder",
      }),
    ).toBeVisible();
    expect(screen.getByText("Customer ordering is not available yet.")).toBeVisible();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in");
  });

  it("shows an account destination for a signed-in session", () => {
    render(<HomeContent signedIn />);

    expect(screen.getByRole("link", { name: "Go to your account" })).toHaveAttribute(
      "href",
      "/account",
    );
    expect(screen.queryByRole("link", { name: "Sign in" })).not.toBeInTheDocument();
  });
});
