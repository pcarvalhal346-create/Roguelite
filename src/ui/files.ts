/** Entrega um ficheiro de texto a quem joga. */
export function hand(name: string, text: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

/** Pede um ficheiro e devolve o que lá está escrito. Quem desiste não tem resposta. */
export function ask(type: string): Promise<string> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    Object.assign(input, { type: 'file', accept: type });
    input.addEventListener('change', () => {
      const [file] = input.files ?? [];
      if (file) file.text().then(resolve, () => resolve(''));
    });
    input.click();
  });
}
