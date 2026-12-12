import { useId } from "react"
import { FolderIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Spinner } from "@/components/ui/spinner"
import { useT } from "@/hooks/use-t"

export function CreateProjectDialog({
  open,
  name,
  pending,
  onOpenChange,
  onNameChange,
  onSubmit,
}: {
  open: boolean
  name: string
  pending: boolean
  onOpenChange: (open: boolean) => void
  onNameChange: (name: string) => void
  onSubmit: (name: string) => void
}) {
  const t = useT()
  const inputId = useId()
  const formId = useId()

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-lg" showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{t("common.createProject")}</DialogTitle>
        </DialogHeader>
        <form
          id={formId}
          aria-busy={pending}
          onSubmit={(event) => {
            event.preventDefault()
            if (name.trim() && !pending) onSubmit(name.trim())
          }}
        >
          <FieldGroup>
            <Field data-disabled={pending || undefined}>
              <FieldLabel htmlFor={inputId} className="sr-only">
                {t("common.projectName")}
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon>
                  <FolderIcon aria-hidden="true" />
                </InputGroupAddon>
                <InputGroupInput
                  id={inputId}
                  autoFocus
                  required
                  value={name}
                  disabled={pending}
                  onChange={(event) => onNameChange(event.target.value)}
                  placeholder={t("common.projectName")}
                />
              </InputGroup>
            </Field>
          </FieldGroup>
        </form>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button type="submit" form={formId} disabled={!name.trim() || pending}>
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {t("common.createProject")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
