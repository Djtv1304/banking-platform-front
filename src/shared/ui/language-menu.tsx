import { Languages } from 'lucide-react'

import { useLanguageStore, type LanguagePreference } from '@/shared/i18n/language-store'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'

const options = [
  { value: 'system', name: 'Sistema' },
  { value: 'es', name: 'Español' },
  { value: 'en', name: 'Inglés' },
] as const

function LanguageOptions() {
  const t = useTranslate()
  const preference = useLanguageStore((state) => state.preference)
  const setPreference = useLanguageStore((state) => state.setPreference)

  return (
    <DropdownMenuRadioGroup
      aria-label={t('Idioma')}
      value={preference}
      onValueChange={(value) => setPreference(value as LanguagePreference)}
    >
      {options.map(({ value, name }) => (
        <DropdownMenuRadioItem key={value} value={value}>{t(name)}</DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

export function LanguageMenu() {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={t('Idioma')} title={t('Idioma')}>
          <Languages aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <LanguageOptions />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function LanguageSubmenu() {
  const t = useTranslate()
  const preference = useLanguageStore((state) => state.preference)
  const selected = options.find(({ value }) => value === preference) ?? options[0]

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="h-9 gap-2.5 rounded-lg px-2.5">
        <Languages aria-hidden className="size-4" />
        {t('Idioma')}
        <span className="ml-auto text-xs text-muted-foreground">{t(selected.name)}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <LanguageOptions />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
