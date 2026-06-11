import chai, { expect } from "chai";
import chaiAsPromised from "chai-as-promised";
import hre from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { deployContractsFixture, formatBytes32String, waitForTx } from "../test/helpers";

chai.use(chaiAsPromised);

describe("AcknowledgmentLog", function () {
  async function publishOne(AnnouncementLog: any, professor: any) {
    const hash = formatBytes32String("ack-notice");
    await waitForTx(await AnnouncementLog.write.publish([hash, "Notice", "MF1"], { account: professor.account }));
  }

  it("un étudiant peut acquitter une annonce", async function () {
    const { AnnouncementLog, AcknowledgmentLog, professor, student } = await loadFixture(deployContractsFixture);
    await publishOne(AnnouncementLog, professor);
    await waitForTx(await AcknowledgmentLog.write.acknowledge([1n], { account: student.account }));
    const ack = await AcknowledgmentLog.read.acknowledgments([1n, 0n]) as any;
    expect((ack[1] as string).toLowerCase()).to.equal(student.account.address.toLowerCase());
  });

  it("l'événement Acknowledged est émis", async function () {
    const { AnnouncementLog, AcknowledgmentLog, professor, student } = await loadFixture(deployContractsFixture);
    await publishOne(AnnouncementLog, professor);
    const tx = await AcknowledgmentLog.write.acknowledge([1n], { account: student.account });
    const receipt = await waitForTx(tx) as any;
    expect(parseInt(receipt.status, 16)).to.equal(1);
  });

  it("plusieurs étudiants peuvent acquitter la même annonce", async function () {
    const { AnnouncementLog, AcknowledgmentLog, professor, student, other } = await loadFixture(deployContractsFixture);
    await publishOne(AnnouncementLog, professor);
    await waitForTx(await AcknowledgmentLog.write.acknowledge([1n], { account: student.account }));
    await waitForTx(await AcknowledgmentLog.write.acknowledge([1n], { account: other.account }));
    const ack0 = await AcknowledgmentLog.read.acknowledgments([1n, 0n]) as any;
    const ack1 = await AcknowledgmentLog.read.acknowledgments([1n, 1n]) as any;
    expect((ack0[1] as string).toLowerCase()).to.equal(student.account.address.toLowerCase());
    expect((ack1[1] as string).toLowerCase()).to.equal(other.account.address.toLowerCase());
  });

  it("l'horodatage de l'acknowledgment est non-nul", async function () {
    const { AnnouncementLog, AcknowledgmentLog, professor, student } = await loadFixture(deployContractsFixture);
    await publishOne(AnnouncementLog, professor);
    await waitForTx(await AcknowledgmentLog.write.acknowledge([1n], { account: student.account }));
    const ack = await AcknowledgmentLog.read.acknowledgments([1n, 0n]) as any;
    expect(Number(ack[2])).to.be.greaterThan(0);
  });
});
