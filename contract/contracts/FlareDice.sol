// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IFlareContractRegistry {
    function getContractAddressByName(string calldata _name) external view returns (address);
}

interface IRandomNumberV2 {
    function getRandomNumber() external view returns (uint256 _randomNumber, bool _isSecure, uint256 _randomTimestamp);
}

contract FlareDice {
    // ─── Errors ───────────────────────────────────────────────────────────────
    error BetTooSmall();
    error BetTooLarge();
    error InsufficientContractBalance();
    error TransferFailed();
    error NotOwner();

    // ─── Events ───────────────────────────────────────────────────────────────
    event GamePlayed(
        address indexed player,
        uint256 indexed gameId,
        uint256 bet,
        bool pickedHigh,
        uint8 roll,
        bool won,
        uint256 payout
    );
    event ContractFunded(address indexed funder, uint256 amount);

    // ─── Constants ────────────────────────────────────────────────────────────
    uint256 public constant MIN_BET = 0.1 ether;
    uint256 public constant MAX_BET = 5 ether;
    uint256 public constant WIN_NUMERATOR = 19;
    uint256 public constant WIN_DENOMINATOR = 10;

    // ─── Storage ──────────────────────────────────────────────────────────────
    address public immutable owner;
    IFlareContractRegistry public immutable registry;
    uint256 private nonce;

    struct GameResult {
        address player;
        uint256 bet;
        bool pickedHigh;
        uint8 roll;
        bool won;
        uint256 payout;
        uint256 timestamp;
    }

    GameResult[] public gameHistory;

    // ─── Constructor ──────────────────────────────────────────────────────────
    constructor(address _registry) payable {
        owner = msg.sender;
        registry = IFlareContractRegistry(_registry);
    }

    // ─── Modifiers ────────────────────────────────────────────────────────────
    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    // ─── Core Game Logic ──────────────────────────────────────────────────────

    /// @notice Play a HIGH/LOW dice game
    /// @param pickHigh true = pick 4-6 (HIGH), false = pick 1-3 (LOW)
    function play(bool pickHigh) external payable {
        uint256 bet = msg.value;

        // Validate bet size
        if (bet < MIN_BET) revert BetTooSmall();
        if (bet > MAX_BET) revert BetTooLarge();

        // Calculate payout and ensure contract can cover it
        uint256 payout = (bet * WIN_NUMERATOR) / WIN_DENOMINATOR;
        if (address(this).balance < payout) revert InsufficientContractBalance();

        // Get randomness
        uint256 seed = _getRandomSeed();

        // Mix in player-specific entropy
        uint256 mixed = uint256(keccak256(abi.encodePacked(seed, msg.sender, nonce++)));

        // Roll 1-6
        uint8 roll = uint8((mixed % 6) + 1);

        // Determine win: HIGH = 4,5,6 | LOW = 1,2,3
        bool won = pickHigh ? (roll >= 4) : (roll <= 3);
        uint256 winPayout = won ? payout : 0;

        uint256 gameId = gameHistory.length;

        // Record result
        gameHistory.push(GameResult({
            player: msg.sender,
            bet: bet,
            pickedHigh: pickHigh,
            roll: roll,
            won: won,
            payout: winPayout,
            timestamp: block.timestamp
        }));

        emit GamePlayed(msg.sender, gameId, bet, pickHigh, roll, won, winPayout);

        // Transfer payout if won
        if (won) {
            (bool success, ) = payable(msg.sender).call{value: payout}("");
            if (!success) revert TransferFailed();
        }
    }

    /// @dev Get a random seed, preferring the secure Flare RNG with fallback
    function _getRandomSeed() internal view returns (uint256) {
        try registry.getContractAddressByName("RandomNumberV2") returns (address rngAddress) {
            if (rngAddress != address(0)) {
                try IRandomNumberV2(rngAddress).getRandomNumber() returns (
                    uint256 randomNumber,
                    bool isSecure,
                    uint256 /*randomTimestamp*/
                ) {
                    if (isSecure) {
                        return randomNumber;
                    }
                } catch {}
            }
        } catch {}

        // Fallback: use block data as entropy source
        return uint256(keccak256(abi.encodePacked(
            blockhash(block.number - 1),
            block.timestamp,
            block.prevrandao
        )));
    }

    // ─── View Functions ───────────────────────────────────────────────────────

    /// @notice Get the last N games
    function getRecentGames(uint256 count) external view returns (GameResult[] memory) {
        uint256 total = gameHistory.length;
        if (count > total) {
            count = total;
        }
        GameResult[] memory result = new GameResult[](count);
        for (uint256 i = 0; i < count; i++) {
            result[i] = gameHistory[total - count + i];
        }
        return result;
    }

    /// @notice Total number of games played
    function totalGames() external view returns (uint256) {
        return gameHistory.length;
    }

    // ─── Owner Functions ──────────────────────────────────────────────────────

    /// @notice Fund the contract with native tokens
    function fund() external payable onlyOwner {
        emit ContractFunded(msg.sender, msg.value);
    }

    /// @notice Withdraw funds from the contract
    function withdraw(uint256 amount) external onlyOwner {
        (bool success, ) = payable(owner).call{value: amount}("");
        if (!success) revert TransferFailed();
    }

    /// @notice Allow receiving native tokens
    receive() external payable {}
}
