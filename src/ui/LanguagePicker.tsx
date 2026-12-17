import LanguageIcon from '@mui/icons-material/Language';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { pickLanguage } from './i18n/translations';

function ownName(tag: string): string {
  const [first = '', ...rest] =
    new Intl.DisplayNames([tag], { type: 'language' }).of(tag) ?? tag;
  return first.toLocaleUpperCase(tag) + rest.join('');
}

export function LanguagePicker({
  languages,
}: {
  readonly languages: readonly string[];
}) {
  const { t, i18n } = useTranslation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const buttonId = useId();
  const menuId = useId();
  const open = anchor !== null;
  return (
    <>
      <IconButton
        id={buttonId}
        aria-label={t('language.choose')}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        onClick={(event) => {
          setAnchor(event.currentTarget);
        }}
      >
        <LanguageIcon />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={open}
        onClose={() => {
          setAnchor(null);
        }}
        slotProps={{ list: { id: menuId, 'aria-labelledby': buttonId } }}
      >
        {languages.map((tag) => (
          <MenuItem
            key={tag}
            lang={tag}
            role="menuitemradio"
            aria-checked={tag === i18n.language}
            onClick={() => {
              pickLanguage(i18n, tag);
              setAnchor(null);
            }}
          >
            {ownName(tag)}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
