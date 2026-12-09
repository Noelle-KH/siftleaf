import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LoginView } from "./LoginView";

describe("LoginView", () => {
  it("renders Siftleaf branding and Google OAuth sign-in link", () => {
    render(<LoginView apiBaseUrl="http://localhost:3001" />);

    expect(screen.getByRole("heading", { name: "Siftleaf" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /使用 Google 帳號登入/i });
    expect(link).toHaveAttribute("href", "http://localhost:3001/api/auth/google");
  });
});
