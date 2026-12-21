import { Languages } from 'lucide-react'

import { useLanguageStore } from '@/shared/i18n/language-store'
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
  { value: 'es', name: 'Español' },
  { value: 'en', name: 'English' },
] as const

function LanguageOptions() {
  const t = useTranslate()
  const language = useLanguageStore((state) => state.language)
  const setPreference = useLanguageStore((state) => state.setPreference)

  return (
    <DropdownMenuRadioGroup
      aria-label={t('Idioma')}
      value={language}
      onValueChange={(value) => {
        if (value === 'es' || value === 'en') setPreference(value)
      }}
    >
      {options.map(({ value, name }) => (
        <DropdownMenuRadioItem key={value} value={value} className="min-h-9 gap-2">
          <span lang={value}>{name}</span>
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

export function LanguageMenu({ compacto = false }: { compacto?: boolean }) {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant={compacto ? "ghost" : "outline"} size={compacto ? "icon" : "preference"}
          aria-label={compacto ? t('Idioma') : undefined} title={compacto ? t('Idioma') : undefined}
          className={compacto ? "size-9 rounded-lg text-muted-foreground" : undefined}>
          <Languages aria-hidden className={compacto ? "size-[18px]" : "size-[18px] text-info"} />
          {!compacto && <span>{t('Idioma')}</span>}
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
  const language = useLanguageStore((state) => state.language)
  const selected = language === 'es' ? 'Español' : 'English'

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="h-9 gap-2.5 rounded-lg px-2.5">
        <Languages aria-hidden className="size-4" />
        {t('Idioma')}
        <span className="ml-auto text-xs text-muted-foreground"><span lang={language}>{selected}</span></span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <LanguageOptions />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
