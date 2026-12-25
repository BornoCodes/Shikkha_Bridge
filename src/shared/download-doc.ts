export async function downloadDoc(title: string, paragraphs: string[]) {
  const { Document, Packer, Paragraph, HeadingLevel } = await import("docx");
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ text: title, heading: HeadingLevel.TITLE }),
          ...paragraphs.map(
            (text) => new Paragraph({ text, spacing: { after: 150 } }),
          ),
        ],
      },
    ],
  });
  const url = URL.createObjectURL(await Packer.toBlob(doc));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = title.replace(/[^\p{L}\p{N}]+/gu, "-") + ".docx";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
