import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { useHydrated } from "./useHydrated";

function Probe() {
  const hydrated = useHydrated();
  return (
    <fieldset disabled={!hydrated}>
      <input aria-label="Email" />
    </fieldset>
  );
}

describe("useHydrated", () => {
  it("keeps a form disabled in the server HTML (typing before the page is ready was lost in Safari)", () => {
    expect(renderToString(<Probe />)).toContain("<fieldset disabled");
  });

  it("enables it in the browser", () => {
    render(<Probe />);
    expect(screen.getByLabelText("Email")).toBeEnabled();
  });
});
