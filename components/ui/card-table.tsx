import { Box, type BoxProps } from "@chakra-ui/react"

/**
 * Wrapper for a table that turns every row into a card when the table has less than `below` px to itself,
 * so nothing is cut off or hidden behind a sideways scroll on phones and tablets.
 *
 * It looks at the width of the wrapper, not of the screen (container query): the same table can be a card list
 * on an iPad, next to the sidebar or in a dialog, and a normal table on a laptop.
 *
 * In card form a cell shows its `data-label` above the value. A cell without `data-label` takes the full width:
 * leave it off the first cell (the card's title), the action buttons and `colSpan` rows. Add `data-wide` to a
 * labelled cell that needs the full width too, such as an avatar with a long name.
 */
export function CardTable({ below = 900, children, ...props }: BoxProps & { below?: number }) {
  return (
    <Box
      w="100%" overflowX="auto"
      css={{
        containerType: "inline-size",
        [`@container (max-width: ${below - 0.02}px)`]: {
          "& table, & tbody": { display: "block", minWidth: 0 },
          "& thead": { display: "none" },
          "& tr": {
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 120px), 1fr))",
            gap: "12px 16px",
            padding: "16px",
            borderBottom: "1px solid #E2E8F0",
          },
          "& tr:last-of-type": { borderBottom: "none" },
          "& td": {
            display: "block", width: "auto", minWidth: 0, padding: 0, border: "none",
            textAlign: "start", whiteSpace: "normal", overflowWrap: "anywhere",
          },
          "& td:not([data-label]), & td[data-wide]": { gridColumn: "1 / -1" },
          "& td[data-label] > *": { width: "fit-content", maxWidth: "100%" },
          "& td:empty": { display: "none" },
          "& td p, & td span": { whiteSpace: "normal" },
          "& td[data-label]::before": {
            content: "attr(data-label)", display: "block", marginBottom: "2px",
            fontFamily: "var(--font-geist-sans), Arial, sans-serif", fontSize: "12px", fontWeight: "600", lineHeight: "1.4", color: "#64748B",
          },
        },
      }}
      {...props}
    >
      {children}
    </Box>
  )
}
