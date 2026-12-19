import { withScriptLock } from './lock';

export function formSecret(): string {
  const props = PropertiesService.getScriptProperties();
  const existing = props.getProperty('FORM_SECRET');
  if (existing) return existing;
  return withScriptLock(() => {
    const again = props.getProperty('FORM_SECRET');
    if (again) return again;
    const secret = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('FORM_SECRET', secret);
    return secret;
  }, 10000);
}
