import { afterEach, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LanguageSwitch from "./LanguageSwitch";
import LocaleRoot from "./LocaleRoot";
import { setLocale, useT } from "@/lib/i18n";

function Greeting() {
  const t = useT();
  return <p>{t("Log out")}</p>;
}

afterEach(() => setLocale("en"));

it("switches the whole app between English and Turkish", async () => {
  const user = userEvent.setup();
  render(
    <LocaleRoot>
      <LanguageSwitch />
      <Greeting />
    </LocaleRoot>,
  );
  expect(screen.getByText("Log out")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "TR – Türkçe" }));
  expect(screen.getByText("Çıkış yap")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "EN – English" }));
  expect(screen.getByText("Log out")).toBeInTheDocument();
});
