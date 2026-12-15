import { render, screen, fireEvent, within } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { InternalTrackerBoard } from "@/components/internal-tracker-board";
import type { ContentItem } from "@/types/database";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
}));

// Mock the actions
vi.mock("@/app/(internal)/[brandSlug]/actions", () => ({
  bulkDeleteContentItemsAction: vi.fn(),
  bulkUpdateContentStatusAction: vi.fn(),
  createContentItemAction: vi.fn(),
  updateContentItemAction: vi.fn(),
}));

function makeItem(overrides: Partial<ContentItem>): ContentItem {
  const now = new Date().toISOString();
  return {
    id: "1",
    brand_id: "brand-x-id",
    title: "Test Item 1",
    status: "idea",
    platform: "instagram_reel",
    content_type: "reel",
    hook: null,
    script_body: null,
    caption: null,
    visual_notes: null,
    scheduled_date: null,
    published_url: null,
    client_feedback: null,
    feedback_requested_at: null,
    approved_at: null,
    approved_by: null,
    created_by: null,
    metadata: {},
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

const fakeItem1 = makeItem({ id: "1", title: "Test Item 1", status: "idea" });

const fakeItem2 = makeItem({
  id: "2",
  title: "Test Item 2",
  status: "drafting",
  platform: "youtube_short",
});

const baseProps = {
  brandSlug: "brand-x",
  brandName: "Brand X",
  items: [fakeItem1, fakeItem2],
};

describe("InternalTrackerBoard density toggle", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("toggle persists view choice to localStorage", () => {
    render(<InternalTrackerBoard {...baseProps} />);
    const toggleButton = screen.getByTestId("tracker-view-list");
    fireEvent.click(toggleButton);
    expect(localStorage.getItem("tathouse:tracker-view:brand-x")).toBe("list");
  });

  it("list view renders a table and hides cards", () => {
    const { container } = render(<InternalTrackerBoard {...baseProps} />);
    const toggleButton = screen.getByTestId("tracker-view-list");
    fireEvent.click(toggleButton);

    expect(container.querySelector("table")).not.toBeNull();
    expect(container.querySelectorAll(".rounded-xl.border.bg-white.p-4")).toHaveLength(0);
  });

  it("card action row collapses quick-move buttons into one advance action", () => {
    render(<InternalTrackerBoard {...baseProps} />);
    expect(screen.getByTestId(`advance-${fakeItem1.id}`)).toHaveTextContent(
      "Advance to Drafting",
    );
    expect(screen.queryByRole("button", { name: /^move to /i })).toBeNull();
  });

  it("switching views preserves selection", () => {
    render(<InternalTrackerBoard {...baseProps} />);

    const checkbox1 = screen.getByLabelText(`Select ${fakeItem1.title}`);
    fireEvent.click(checkbox1);
    expect(checkbox1).toBeChecked();

    const toggleButton = screen.getByTestId("tracker-view-list");
    fireEvent.click(toggleButton);

    const table = screen.getByRole("table");
    const tableCheckbox1 = within(table).getByLabelText(
      `Select ${fakeItem1.title}`,
    );
    expect(tableCheckbox1).toBeChecked();
  });
});
