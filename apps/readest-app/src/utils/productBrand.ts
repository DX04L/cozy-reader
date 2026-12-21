// Keep upstream translation keys, compatibility identifiers and real third-party
// service names intact; only the app's display name is rebranded.
export const localizeProductBrand = (key: string, message: string): string => {
  if (!/\bReadest\b/.test(key)) return message;
  if (
    /Readest (?:Cloud|account|servers?|address|browser extension|Plus|Pro|Premium|\{\{plan\}\})|Send to Readest|support@readest\.com|from Readest by the Cozy Reader project|Based on Readest|Get Help from the Readest Community/i.test(
      key,
    )
  ) {
    return message;
  }
  return message.replace(/\bReadest\b/g, 'Cozy Reader');
};
