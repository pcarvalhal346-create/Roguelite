declare global {
  /** Onde o jogo está metido noutra página ou numa loja, os ficheiros podem ter de sair por outra porta. Diz se saíram. */
  var handOver: ((name: string, text: string) => Promise<boolean>) | undefined;
}

/** Entrega um ficheiro de texto a quem joga. Falso se não o quis, ou se não houve maneira. */
export async function hand(name: string, text: string): Promise<boolean> {
  if (globalThis.handOver) return globalThis.handOver(name, text);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  return true;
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
