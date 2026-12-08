// Static, trusted bootstrap runs before content paints. No user data is interpolated.
export function ThemeScript() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `try{document.documentElement.dataset.theme=localStorage.getItem('cn-theme')==='light'?'light':'dark'}catch{document.documentElement.dataset.theme='dark'}`,
      }}
    />
  );
}
