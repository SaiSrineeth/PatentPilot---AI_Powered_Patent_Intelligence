export function getGooglePatentUrl(patentNumber: string) {
  return `https://patents.google.com/patent/${patentNumber.replace(/-/g, "")}`;
}