import chai, { expect } from "chai";
import chaiAsPromised from "chai-as-promised";
import hre from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { deployContractsFixture, formatBytes32String, waitForTx, expectWriteToRevert } from "./helpers";

chai.use(chaiAsPromised);

describe("Academic Assistant Smart Contracts", function () {
  // fixture is provided by test/helpers.ts

  it("Publier en tant que professeur", async function () {
    const { AnnouncementLog, professor } = await loadFixture(deployContractsFixture);

    const hash = formatBytes32String("1234");
    // IMPORTANT: use the professor wallet client explicitly as sender
    const txHash = await AnnouncementLog.write.publish([hash, "Exam", "MF1"], { account: professor.account });
    await waitForTx(txHash);

    const announcementTuple = (await AnnouncementLog.read.announcements([1n])) as unknown as any;
    const contentHash = announcementTuple[1];
    expect(contentHash).to.equal(hash);
  });

  it("Publier en tant qu'étudiant doit échouer", async function () {
    const { AnnouncementLog, student } = await loadFixture(deployContractsFixture);

    const hash = formatBytes32String("5678");
    await expectWriteToRevert(AnnouncementLog.write.publish([hash, "Homework", "MF1"], { account: student.account }));
  });

  it("Vérifier hash correct", async function () {
    const { AnnouncementLog, professor } = await loadFixture(deployContractsFixture);

    const hash = formatBytes32String("9999");
    const txHash = await AnnouncementLog.write.publish([hash, "Schedule", "MF1"], { account: professor.account });
    await waitForTx(txHash);

    const result = await AnnouncementLog.read.verify([1n, hash]);
    expect(result).to.be.true;
  });

  it("Vérifier hash modifié doit échouer", async function () {
    const { AnnouncementLog, professor } = await loadFixture(deployContractsFixture);

    const hash = formatBytes32String("aaaa");
    const txHash = await AnnouncementLog.write.publish([hash, "Schedule", "MF1"], { account: professor.account });
    await waitForTx(txHash);

    const fakeHash = formatBytes32String("bbbb");
    const result = await AnnouncementLog.read.verify([1n, fakeHash]);
    expect(result).to.be.false;
  });

  it("Acknowledge par bon groupe", async function () {
    const { AnnouncementLog, AcknowledgmentLog, RoleManager, student, clients } = await loadFixture(deployContractsFixture);

    // publish an announcement first using the professor client (clients[1])
    const hash = formatBytes32String("ack-test");
    const txHashPublish = await AnnouncementLog.write.publish([hash, "Notice", "MF1"], { account: clients[1].account });
    await waitForTx(txHashPublish);

    // sanity: student has role
    const STUDENT_ROLE = await RoleManager.read.STUDENT_ROLE();
    const has = await RoleManager.read.hasRole([STUDENT_ROLE, student.account.address as `0x${string}`]);
    expect(has).to.be.true;

    // acknowledge (write) and wait for tx (student as sender)
    const txHashAck = await AcknowledgmentLog.write.acknowledge([1n], { account: student.account });
    await waitForTx(txHashAck);

    // read first acknowledgment by index 0 (acknowledgments(announcementId, index))
    const ackTuple = (await AcknowledgmentLog.read.acknowledgments([1n, 0n])) as unknown as any;
    const studentAddr = ackTuple[1] as string;
    expect(studentAddr.toLowerCase()).to.equal((student.account.address as string).toLowerCase());
  });

  it("Acknowledge par un compte non-étudiant (comportement du contrat: autorisé)", async function () {
    const { AnnouncementLog, AcknowledgmentLog, other, clients } = await loadFixture(deployContractsFixture);

    // publish an announcement first
    const hash = formatBytes32String("ack-other");
    const txHashPublish = await AnnouncementLog.write.publish([hash, "Notice", "MF1"], { account: clients[1].account });
    await waitForTx(txHashPublish);

    // other acknowledges (contract currently allows any sender)
    const txHashAck = await AcknowledgmentLog.write.acknowledge([1n], { account: other.account });
    await waitForTx(txHashAck);

    const ackTuple = (await AcknowledgmentLog.read.acknowledgments([1n, 0n])) as unknown as any;
    const addr = ackTuple[1] as string;
    expect(addr.toLowerCase()).to.equal((other.account.address as string).toLowerCase());
  });
});
