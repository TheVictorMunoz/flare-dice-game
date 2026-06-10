// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

// Predict whether FLR/USD goes UP or DOWN over next ~10 blocks (~50 seconds)
// Uses Flare's FtsoRegistry to read on-chain price

interface IFlareContractRegistry {
    function getContractAddressByName(string calldata _name) external view returns (address);
}

interface IFtsoRegistry {
    function getCurrentPriceWithDecimals(string calldata _symbol)
        external view returns (uint256 _price, uint256 _timestamp, uint256 _decimals);
}

contract FtsoPredict {
    IFlareContractRegistry public immutable registry;
    address public owner;

    uint256 public constant RESOLVE_DELAY = 10;  // blocks (~50s on Flare)
    uint256 public constant MIN_BET = 0.1 ether;
    uint256 public constant MAX_BET = 5 ether;
    uint256 public constant WIN_NUMERATOR = 19;
    uint256 public constant WIN_DENOMINATOR = 10;

    struct Prediction {
        address player;
        uint256 amount;
        bool bullish;           // true = bet UP, false = bet DOWN
        uint256 openPrice;      // FLR/USD price × 10^decimals at bet time
        uint256 openDecimals;
        uint256 openBlock;
        bool resolved;
        bool won;
        uint256 payout;
        uint256 closePrice;
        uint256 timestamp;
    }

    Prediction[] public predictions;
    mapping(address => uint256[]) public playerPredictions;

    event PredictionPlaced(
        uint256 indexed id,
        address indexed player,
        uint256 amount,
        bool bullish,
        uint256 openPrice,
        uint256 openDecimals
    );
    event PredictionResolved(
        uint256 indexed id,
        address indexed player,
        bool won,
        uint256 closePrice,
        uint256 payout
    );

    error BetTooSmall();
    error BetTooLarge();
    error TooEarlyToResolve();
    error AlreadyResolved();
    error InsufficientContractBalance();
    error TransferFailed();
    error PriceFeedUnavailable();
    error NotOwner();

    constructor(address _registry) payable {
        owner = msg.sender;
        registry = IFlareContractRegistry(_registry);
    }

    function _getFLRPrice() internal view returns (uint256 price, uint256 decimals) {
        address ftsoRegAddr = registry.getContractAddressByName("FtsoRegistry");
        require(ftsoRegAddr != address(0), "FtsoRegistry not found");
        IFtsoRegistry ftsoReg = IFtsoRegistry(ftsoRegAddr);
        (price, , decimals) = ftsoReg.getCurrentPriceWithDecimals("FLR");
        require(price > 0, "Price unavailable");
    }

    function placeBet(bool bullish) external payable {
        if (msg.value < MIN_BET) revert BetTooSmall();
        if (msg.value > MAX_BET) revert BetTooLarge();
        uint256 maxPayout = (msg.value * WIN_NUMERATOR) / WIN_DENOMINATOR;
        if (address(this).balance < maxPayout) revert InsufficientContractBalance();

        (uint256 openPrice, uint256 openDecimals) = _getFLRPrice();

        uint256 id = predictions.length;
        predictions.push(Prediction({
            player: msg.sender,
            amount: msg.value,
            bullish: bullish,
            openPrice: openPrice,
            openDecimals: openDecimals,
            openBlock: block.number,
            resolved: false,
            won: false,
            payout: 0,
            closePrice: 0,
            timestamp: block.timestamp
        }));
        playerPredictions[msg.sender].push(id);

        emit PredictionPlaced(id, msg.sender, msg.value, bullish, openPrice, openDecimals);
    }

    function resolveBet(uint256 id) external {
        Prediction storage pred = predictions[id];
        if (pred.resolved) revert AlreadyResolved();
        if (block.number < pred.openBlock + RESOLVE_DELAY) revert TooEarlyToResolve();

        (uint256 closePrice,) = _getFLRPrice();
        bool priceWentUp = closePrice > pred.openPrice;
        bool won = pred.bullish ? priceWentUp : !priceWentUp;
        uint256 payout = won ? (pred.amount * WIN_NUMERATOR) / WIN_DENOMINATOR : 0;

        pred.resolved = true;
        pred.won = won;
        pred.payout = payout;
        pred.closePrice = closePrice;

        emit PredictionResolved(id, pred.player, won, closePrice, payout);

        if (won) {
            (bool success,) = payable(pred.player).call{value: payout}("");
            if (!success) revert TransferFailed();
        }
    }

    function getPlayerPredictions(address player) external view returns (uint256[] memory) {
        return playerPredictions[player];
    }

    function totalPredictions() external view returns (uint256) {
        return predictions.length;
    }

    function fund() external payable {
        if (msg.sender != owner) revert NotOwner();
    }

    function withdraw(uint256 amount) external {
        if (msg.sender != owner) revert NotOwner();
        (bool success,) = payable(owner).call{value: amount}("");
        if (!success) revert TransferFailed();
    }

    receive() external payable {}
}
