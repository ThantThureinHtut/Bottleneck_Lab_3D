import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import CatalogPage from "../src/app/catalog/page";
import ReportsPage from "../src/app/report/page";
import LabPage from "../src/app/lab/[jobId]/page";
import ReportPage from "../src/app/report/[jobId]/page";
import { MainNav } from "../src/components/ui/MainNav";
import { StatePanel } from "../src/components/ui/StatePanel";
import { demoTickets } from "../src/components/ui/mock-shell-data";
import { demoBundle } from "../src/data";

// notFound() throws a special Next error; capture it so tests can assert on it.
vi.mock("next/navigation", async (importActual) => {
  const actual = await importActual<typeof import("next/navigation")>();
  return {
    ...actual,
    usePathname: () => "/catalog",
    notFound: () => {
      throw new Error("NEXT_NOT_FOUND");
    },
  };
});

test("primary nav exposes the three menu routes with the active route marked", () => {
  const html = renderToStaticMarkup(<MainNav />);
  expect(html).toContain('href="/"');
  expect(html).toContain('href="/catalog"');
  expect(html).toContain('href="/report"');
  // usePathname is mocked to /catalog, so that link is the current page.
  expect(html).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/catalog"/);
});

test("catalog renders every demo component grouped and labels demo pricing", () => {
  const html = renderToStaticMarkup(<CatalogPage />);
  for (const part of demoBundle.catalog.components) {
    expect(html).toContain(part.name);
  }
  expect(html).toContain("demo price");
});

test("reports shows an empty state when no job is completed", () => {
  const html = renderToStaticMarkup(<ReportsPage />);
  expect(html).toContain("No reports yet");
  expect(html).toContain('role="status"');
});

test("each lab route renders the real job with no scripted result before the player checks", async () => {
  for (const ticket of demoTickets) {
    const element = await LabPage({ params: Promise.resolve({ jobId: ticket.id }) });
    const html = renderToStaticMarkup(element);
    expect(html).toContain('aria-label="PC workbench"');
    expect(html).toContain("No result yet");
    expect(html).toContain("Check Result");
    expect(html).toContain("Reset job");
    expect(html).not.toContain("Not deliverable");
  }
});

test("report route renders a service report for a known job", async () => {
  const ticket = demoTickets[0];
  const element = await ReportPage({ params: Promise.resolve({ jobId: ticket.id }) });
  const html = renderToStaticMarkup(element);
  expect(html).toContain("Service report");
});

test("unknown job id triggers notFound in lab and report routes", async () => {
  await expect(
    LabPage({ params: Promise.resolve({ jobId: "no-such-job" }) }),
  ).rejects.toThrow("NEXT_NOT_FOUND");
  await expect(
    ReportPage({ params: Promise.resolve({ jobId: "no-such-job" }) }),
  ).rejects.toThrow("NEXT_NOT_FOUND");
});

test("state panel announces loading politely and errors assertively", () => {
  const loading = renderToStaticMarkup(
    <StatePanel variant="loading" title="Loading" />,
  );
  expect(loading).toMatch(/aria-live="polite"/);
  const error = renderToStaticMarkup(
    <StatePanel variant="error" title="Failed" />,
  );
  expect(error).toMatch(/role="alert"/);
  expect(error).toMatch(/aria-live="assertive"/);
});
