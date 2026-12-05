import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { extractOfficialSources } from "./grounding.ts";

Deno.test("accepts citations only from exact or subdomains of official Indian sources", () => {
  const result = extractOfficialSources({
    choices: [{ message: { annotations: [
      { type: "url_citation", url_citation: { title: "India Code", url: "https://www.indiacode.nic.in/handle/1" } },
      { type: "url_citation", url_citation: { title: "GST Tutorial", url: "https://tutorial.gst.gov.in/userguide/" } },
    ] } }],
  });
  assertEquals(result.length, 2);
  assertEquals(result[0].title, "India Code");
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
  assertEquals(result, []);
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
  assertEquals(result.length, 8);
  assertEquals(new Set(result.map((item) => item.url)).size, 8);
});

Deno.test("does not treat plain-text URLs as provider citations", () => {
  const result = extractOfficialSources({
    choices: [{ message: { content: "See https://indiacode.nic.in/act/1" } }],
  });
  assertEquals(result, []);
});
