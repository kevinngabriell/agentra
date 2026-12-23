import { Box, Skeleton } from "@chakra-ui/react"

/** Placeholder for the content area while a page works out whether it may render (instead of a blank screen, FF-38). */
export function PageSkeleton() {
  return (
    <Box bg="#F4F6F9" minH="100vh" aria-busy="true" aria-label="Memuat">
      <Box ml={{ base: 0, md: "250px" }} pt={{ base: "72px", md: "24px" }} px={{ base: "16px", md: "32px" }}>
        <Skeleton h="32px" w="220px" borderRadius="md" mb="24px" />
        <Skeleton h="120px" borderRadius="lg" mb="16px" />
        <Skeleton h="260px" borderRadius="lg" />
      </Box>
    </Box>
  )
}
