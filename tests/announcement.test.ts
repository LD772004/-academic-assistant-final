import chai, { expect } from "chai";
import chaiAsPromised from "chai-as-promised";
import hre from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { deployContractsFixture, formatBytes32String, waitForTx, expectWriteToRevert } from "../test/helpers";

chai.use(chaiAsPromised);

describe("AnnouncementLog", function () {
  it("publie une annonce en tant que professeur", async function () {
    const { AnnouncementLog, professor } = await loadFixture(deployContractsFixture);
    const hash = formatBytes32String("exam-info");
    const tx = await AnnouncementLog.write.publish([hash, "exam", "MF1"], { account: professor.account });
    await waitForTx(tx);
    const count = await AnnouncementLog.read.announcementCount();
    expect(Number(count)).to.equal(1);
  });

  it("rejette la publication par un non-professeur", async function () {
    const { AnnouncementLog, student } = await loadFixture(deployContractsFixture);
    const hash = formatBytes32String("forbidden");
    await expectWriteToRevert(AnnouncementLog.write.publish([hash, "cours", "MF1"], { account: student.account }));
  });

  it("vérifie un hash correct", async function () {
    const { AnnouncementLog, professor } = await loadFixture(deployContractsFixture);
    const hash = formatBytes32String("verify-ok");
    await waitForTx(await AnnouncementLog.write.publish([hash, "td", "MF1"], { account: professor.account }));
    const ok = await AnnouncementLog.read.verify([1n, hash]);
    expect(ok).to.be.true;
  });

  it("échoue sur un hash altéré", async function () {
    const { AnnouncementLog, professor } = await loadFixture(deployContractsFixture);
    const hash = formatBytes32String("original");
    await waitForTx(await AnnouncementLog.write.publish([hash, "général", "MF1"], { account: professor.account }));
    const bad = formatBytes32String("tampered");
    const ok = await AnnouncementLog.read.verify([1n, bad]);
    expect(ok).to.be.false;
  });

  it("incrémente announcementCount à chaque publication", async function () {
    const { AnnouncementLog, professor } = await loadFixture(deployContractsFixture);
    await waitForTx(await AnnouncementLog.write.publish([formatBytes32String("a1"), "cours", "MF1"], { account: professor.account }));
    await waitForTx(await AnnouncementLog.write.publish([formatBytes32String("a2"), "exam", "MF2"], { account: professor.account }));
    const count = await AnnouncementLog.read.announcementCount();
    expect(Number(count)).to.equal(2);
  });
});
