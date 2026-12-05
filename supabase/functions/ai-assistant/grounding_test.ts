import { extractOfficialSources } from "./grounding.ts";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

Deno.test("accepts citations only from exact or subdomains of official Indian sources", () => {
  const result = extractOfficialSources({
    choices: [{ message: { annotations: [
      { type: "url_citation", url_citation: { title: "India Code", url: "https://www.indiacode.nic.in/handle/1" } },
      { type: "url_citation", url_citation: { title: "GST Tutorial", url: "https://tutorial.gst.gov.in/userguide/" } },
    ] } }],
  });
  assert(result.length === 2, "expected two official citations");
  assert(result[0].title === "India Code", "preserves source title");
});

Deno.test("rejects lookalike domains, insecure URLs, credentials and non-official sites", () => {
  const result = extractOfficialSources({
    choices: [{ message: { annotations: [
      { type: "url_citation", url_citation: { url: "https://indiacode.nic.in.attacker.example/law" } },
      { type: "url_citation", url_citation: { url: "http://indiacode.nic.in/law" } },
      { type: "url_citation", url_citation: { url: "https://user:pass@indiacode.nic.in/law" } },
      { type: "url_citation", url_citation: { url: "https://example.com/law" } },
    ] } }],
  });
  assert(result.length === 0, "non-official and unsafe URLs must be rejected");
});

Deno.test("deduplicates citations and caps source links at eight", () => {
  const annotations = Array.from({ length: 12 }, (_, index) => ({
    type: "url_citation",
    url_citation: {
      title: "Source " + index,
      url: "https://indiacode.nic.in/act/" + (index % 10),
    },
  }));
  const result = extractOfficialSources({ choices: [{ message: { annotations } }] });
  assert(result.length === 8, "at most eight citations are returned");
  assert(new Set(result.map((item) => item.url)).size === 8, "citations are unique");
});

Deno.test("does not treat plain-text URLs as provider citations", () => {
  const result = extractOfficialSources({
    choices: [{ message: { content: "See https://indiacode.nic.in/act/1" } }],
  });
  assert(result.length === 0, "only provider citation annotations count as sources");
});
