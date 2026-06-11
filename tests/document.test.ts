import chai, { expect } from "chai";
import chaiAsPromised from "chai-as-promised";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { deployContractsFixture, waitForTx } from "../test/helpers";
import crypto from "crypto";

chai.use(chaiAsPromised);

function sha256Bytes32(content: string): `0x${string}` {
  const hex = crypto.createHash("sha256").update(Buffer.from(content)).digest("hex");
  return ("0x" + hex.slice(0, 64)) as `0x${string}`;
}

describe("DocumentRegistry", function () {
  it("enregistre un document avec hash", async function () {
    const { DocumentRegistry, clients } = await loadFixture(deployContractsFixture);
    const hash = sha256Bytes32("cours-pdf-content");
    await waitForTx(await DocumentRegistry.write.register([hash, "cours.pdf", "MF1"], { account: clients[1].account }));
    const verified = await DocumentRegistry.read.verifyDocument([hash]);
    expect(verified).to.be.true;
  });

  it("verifyDocument retourne false pour un hash inconnu", async function () {
    const { DocumentRegistry } = await loadFixture(deployContractsFixture);
    const fakeHash = sha256Bytes32("inexistant");
    const verified = await DocumentRegistry.read.verifyDocument([fakeHash]);
    expect(verified).to.be.false;
  });

  it("stocke le nom et le groupe correctement", async function () {
    const { DocumentRegistry, clients } = await loadFixture(deployContractsFixture);
    const hash = sha256Bytes32("exercices-td");
    await waitForTx(await DocumentRegistry.write.register([hash, "exercices.pdf", "MF2"], { account: clients[1].account }));
    const doc = await DocumentRegistry.read.documents([hash]) as any;
    expect(doc[1]).to.equal("exercices.pdf");
    expect(doc[2]).to.equal("MF2");
  });

  it("deux documents distincts ont des hash différents", async function () {
    const { DocumentRegistry, clients } = await loadFixture(deployContractsFixture);
    const h1 = sha256Bytes32("doc-v1");
    const h2 = sha256Bytes32("doc-v2");
    await waitForTx(await DocumentRegistry.write.register([h1, "v1.pdf", "MF1"], { account: clients[1].account }));
    await waitForTx(await DocumentRegistry.write.register([h2, "v2.pdf", "MF1"], { account: clients[1].account }));
    expect(h1).to.not.equal(h2);
    expect(await DocumentRegistry.read.verifyDocument([h1])).to.be.true;
    expect(await DocumentRegistry.read.verifyDocument([h2])).to.be.true;
  });
});
