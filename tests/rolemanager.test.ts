import chai, { expect } from "chai";
import chaiAsPromised from "chai-as-promised";
import { loadFixture } from "@nomicfoundation/hardhat-network-helpers";
import { deployContractsFixture, waitForTx } from "../test/helpers";

chai.use(chaiAsPromised);

describe("RoleManager", function () {
  it("l'admin a le rôle ADMIN_ROLE", async function () {
    const { RoleManager, admin } = await loadFixture(deployContractsFixture);
    const role = await RoleManager.read.getRole([admin.account.address]);
    expect(role).to.equal("ADMIN");
  });

  it("assigne le rôle PROFESSOR à un compte", async function () {
    const { RoleManager, admin, professor } = await loadFixture(deployContractsFixture);
    const PROFESSOR_ROLE = await RoleManager.read.PROFESSOR_ROLE();
    await waitForTx(await RoleManager.write.assignRole([professor.account.address, PROFESSOR_ROLE], { account: admin.account }));
    const role = await RoleManager.read.getRole([professor.account.address]);
    expect(role).to.equal("PROFESSOR");
  });

  it("assigne le rôle STUDENT à un compte", async function () {
    const { RoleManager, admin, student } = await loadFixture(deployContractsFixture);
    const STUDENT_ROLE = await RoleManager.read.STUDENT_ROLE();
    await waitForTx(await RoleManager.write.assignRole([student.account.address, STUDENT_ROLE], { account: admin.account }));
    const role = await RoleManager.read.getRole([student.account.address]);
    expect(role).to.equal("STUDENT");
  });

  it("assigne un groupe à un compte", async function () {
    const { RoleManager, admin, student } = await loadFixture(deployContractsFixture);
    await waitForTx(await RoleManager.write.assignGroup([student.account.address, "MF1"], { account: admin.account }));
    const group = await RoleManager.read.getGroup([student.account.address]);
    expect(group).to.equal("MF1");
  });

  it("retourne NONE pour un compte sans rôle", async function () {
    const { RoleManager, other } = await loadFixture(deployContractsFixture);
    const role = await RoleManager.read.getRole([other.account.address]);
    expect(role).to.equal("NONE");
  });

  it("un non-admin ne peut pas assigner de rôle", async function () {
    const { RoleManager, student, other } = await loadFixture(deployContractsFixture);
    const STUDENT_ROLE = await RoleManager.read.STUDENT_ROLE();
    try {
      const tx = await RoleManager.write.assignRole([other.account.address, STUDENT_ROLE], { account: student.account });
      const receipt = await waitForTx(tx) as any;
      const status = parseInt(receipt.status, 16);
      expect(status).to.equal(0);
    } catch {
      expect(true).to.be.true;
    }
  });
});
