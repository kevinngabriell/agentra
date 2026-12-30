"use client"

import { useEffect, type ReactNode } from "react"
import { Button, Dialog, Field, Flex, Grid, Portal } from "@chakra-ui/react"
import { FIELD_LABEL } from "./styles"
import { useOpenOnMount } from "./use-open-on-mount"
import { ErrorAlert } from "./error-alert"

/** A save error: the message, and the API request_id when there is one (see errorInfo in lib/api/client). */
export type FormError = { message: string; requestId?: string }

/**
 * Modal with a title, a scrolling body, an inline error and Batal / submit buttons.
 *
 * Render it conditionally (`{x && <SomeDialog onClose={() => setX(null)} />}`). It closes through Chakra's
 * exit and calls `onClose` once that finished, see useOpenOnMount for why it cannot simply be unmounted.
 */
export function FormDialog({ title, size = "520px", saving, error, submitLabel = "Simpan", submitDisabled = false, hideCancel = false, closed = false, onClose, onSubmit, children }: {
    title: string
    size?: string
    saving: boolean
    error: string | FormError | null
    submitLabel?: string
    /** Greys out the submit button until the form can be saved. */
    submitDisabled?: boolean
    /** Hides the Batal button, for dialogs that only show something and whose submit button just closes them. */
    hideCancel?: boolean
    /** Set to true after a successful save to close the dialog; onClose then runs once it has closed. */
    closed?: boolean
    onClose: () => void
    onSubmit: () => void
    children: ReactNode
}) {
    const { open, close: requestClose } = useOpenOnMount()
    const close = () => { if (!saving) requestClose() }
    useEffect(() => { if (closed) requestClose() }, [closed, requestClose])

    return (
        <Dialog.Root open={open} scrollBehavior="inside" lazyMount unmountOnExit
            onOpenChange={(d) => { if (!d.open) close() }} onExitComplete={onClose}>
            <Portal>
            <Dialog.Backdrop bg="rgba(0,0,0,0.25)" zIndex={1500} />
            <Dialog.Positioner zIndex={1501}>
                <Dialog.Content bg="white" borderRadius="16px" maxW={size} w="94vw" shadow="xl">
                    <Dialog.Header px="24px" pt="24px" pb="0">
                        <Dialog.Title color="#0D1B3E" fontSize="18px" fontWeight="bold">{title}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body px="24px" py="16px">
                        <Flex flexDir="column" gap="16px">
                            {/* The error sits above the fields so it is seen right after the save button is pressed. */}
                            {error && (typeof error === "string"
                                ? <ErrorAlert status="error" message={error} />
                                : <ErrorAlert status="error" message={error.message} requestId={error.requestId} />)}
                            {children}
                        </Flex>
                    </Dialog.Body>
                    <Dialog.Footer px="24px" pb="24px" pt="12px" gap="12px" flexWrap="wrap">
                        {!hideCancel && <Button variant="outline" h="44px" px="24px" fontSize="15px" color="#111827" borderColor="#94A3B8" disabled={saving} onClick={close}>Batal</Button>}
                        <Button h="44px" px="24px" bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" _hover={{ bg: "#1A2F5C" }} loading={saving} disabled={submitDisabled} onClick={onSubmit}>{submitLabel}</Button>
                    </Dialog.Footer>
                </Dialog.Content>
            </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    )
}

export function FormField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        // Field.Root gives the label and the control a shared id, so the label names the input and
        // clicking it focuses the input (FI-19).
        <Field.Root>
            <Flex flexDir="column" gap="6px" w="100%">
                <Field.Label {...FIELD_LABEL} mb={0}>{label}</Field.Label>
                {children}
                {hint && <Field.HelperText fontSize="15px" color="#475569">{hint}</Field.HelperText>}
            </Flex>
        </Field.Root>
    )
}

/** Two fields side by side on wider screens, stacked on phones. */
export function FormRow({ children }: { children: ReactNode }) {
    return <Grid templateColumns={{ base: "1fr", sm: "1fr 1fr" }} gap="12px">{children}</Grid>
}
