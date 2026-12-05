import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import JobBoardPage from "../src/app/page";
import { demoTickets } from "../src/components/ui/mock-shell-data";

test("job board page renders the board heading", () => {
  const html = renderToStaticMarkup(<JobBoardPage />);
  expect(html).toMatch(/<h1[^>]*>(?:.*>)?Job board<\/h1>/);
});

test("job board lists every demo ticket with an accept link to its lab", () => {
  const html = renderToStaticMarkup(<JobBoardPage />);
  for (const ticket of demoTickets) {
    expect(html).toContain(ticket.customerFacts.title);
    expect(html).toContain(`/lab/${ticket.id}`);
  }
});

test("job board does not leak witness or private fault data", () => {
  const html = renderToStaticMarkup(<JobBoardPage />);
  expect(html).not.toContain("witnessSolution");
  expect(html).not.toContain("feasibleCostSen");
});
