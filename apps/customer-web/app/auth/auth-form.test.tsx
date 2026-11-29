import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthForm } from "./auth-form";

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  signUp: vi.fn(),
  resetPassword: vi.fn(),
  updateUser: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mocks.replace, refresh: mocks.refresh }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/lib/supabase/client", () => ({
  getSupabaseBrowserClient: () => ({
    auth: {
      signInWithPassword: mocks.signIn,
      signUp: mocks.signUp,
      resetPasswordForEmail: mocks.resetPassword,
      updateUser: mocks.updateUser,
    },
  }),
}));

describe("customer authentication form", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.signUp.mockResolvedValue({ error: null });
    mocks.signIn.mockResolvedValue({ error: null });
    mocks.resetPassword.mockResolvedValue({ error: null });
    mocks.updateUser.mockResolvedValue({ error: null });
  });

  it("uses Supabase email signup with name metadata and a local verification callback", async () => {
    render(<AuthForm mode="sign-up" />);
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Ada" } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "LPG" } });
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "ada@example.test" },
    });
    fireEvent.change(screen.getByLabelText(/^Password/), {
      target: { value: "AeLpgSecure2026!" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Create account" }).closest("form")!);

    await waitFor(() => expect(mocks.signUp).toHaveBeenCalledTimes(1));
    expect(mocks.signUp).toHaveBeenCalledWith({
      email: "ada@example.test",
      password: "AeLpgSecure2026!",
      options: expect.objectContaining({
        emailRedirectTo: expect.stringContaining("/auth/callback?next=%2Faccount"),
        data: { first_name: "Ada", last_name: "LPG" },
      }),
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "a verification link is on its way",
    );
  });

  it("shows a generic sign-in failure without exposing provider account details", async () => {
    mocks.signIn.mockResolvedValue({ error: new Error("provider-specific failure") });
    render(<AuthForm mode="sign-in" />);
    fireEvent.change(screen.getByLabelText("Email address"), {
      target: { value: "ada@example.test" },
    });
    fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: "wrong-password" } });
    fireEvent.submit(screen.getByRole("button", { name: "Sign in" }).closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password is incorrect");
    expect(screen.getByRole("alert")).not.toHaveTextContent("provider-specific failure");
  });
});
