// Schriftdateien werden beim Bauen als data:-Adresse eingebettet
declare module "*.woff2" {
  const url: string;
  export default url;
}
