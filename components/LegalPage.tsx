import { Box, Heading, Text, VStack } from "@chakra-ui/react"
import Link from "next/link"
import { TERMS_EFFECTIVE_LABEL } from "@/lib/legal"

export interface LegalSection {
  title: string
  paragraphs?: string[]
  items?: string[]
}

/** Shared layout of /terms and /privacy. */
export function LegalPage({ title, intro, sections }: { title: string; intro: string; sections: LegalSection[] }) {
  return (
    <Box maxW="800px" mx="auto" px={{ base: 6, md: 12 }} py={{ base: 8, md: 16 }} bg="white" minH="100vh">
      <VStack align="flex-start" gap={6} textAlign="left">
        <Link href="/" style={{ color: "#3B82F6", fontSize: "14px" }}>← Kembali ke beranda</Link>
        <Heading as="h1" fontSize={{ base: "2xl", md: "3xl" }} color="#0D1B3E">{title}</Heading>
        <Text fontSize="sm" color="gray.500">Berlaku sejak {TERMS_EFFECTIVE_LABEL}</Text>
        <Text fontSize="md" color="gray.700" lineHeight="1.75">{intro}</Text>
        {sections.map((s, i) => (
          <VStack key={s.title} as="section" align="flex-start" gap={3}>
            <Heading as="h2" fontSize="lg" color="#0D1B3E">{i + 1}. {s.title}</Heading>
            {s.paragraphs?.map((p) => (
              <Text key={p} fontSize="md" color="gray.700" lineHeight="1.75">{p}</Text>
            ))}
            {s.items && (
              <Box as="ul" pl={6} listStyleType="disc" color="gray.700" lineHeight="1.75">
                {s.items.map((item) => <li key={item}>{item}</li>)}
              </Box>
            )}
          </VStack>
        ))}
      </VStack>
    </Box>
  )
}
