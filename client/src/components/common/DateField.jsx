import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, isValid, parse } from 'date-fns';

const ISO_FORMAT = 'yyyy-MM-dd';

/**
 * Selector de fecha de MUI X (DatePicker) que trabaja con cadenas ISO `yyyy-MM-dd`.
 * Se usa en formularios y filtros para mantener el mismo formato que espera la API.
 */
export default function DateField({
  label,
  value = '',
  onChange,
  minDate,
  maxDate,
  size = 'small',
  fullWidth = true,
  helperText,
  disabled = false,
  sx,
}) {
  const parsed = value ? parse(String(value).slice(0, 10), ISO_FORMAT, new Date()) : null;
  const dateValue = parsed && isValid(parsed) ? parsed : null;

  const handleChange = (date) => {
    if (!date || !isValid(date)) {
      onChange?.('');
      return;
    }
    onChange?.(format(date, ISO_FORMAT));
  };

  return (
    <DatePicker
      label={label}
      value={dateValue}
      onChange={handleChange}
      format="dd/MM/yyyy"
      minDate={minDate}
      maxDate={maxDate}
      disabled={disabled}
      sx={sx}
      slotProps={{
        textField: { size, fullWidth, helperText },
        field: { clearable: true },
      }}
    />
  );
}
