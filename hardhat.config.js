require("@nomicfoundation/hardhat-toolbox-viem");

/**
 * This CommonJS Hardhat config mirrors hardhat.config.ts and is added so
 * compiled Node processes can load a JS config instead of trying to parse
 * the TypeScript config file.
 */
module.exports = {
  solidity: "0.8.28",
};
