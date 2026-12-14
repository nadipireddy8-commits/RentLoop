// =========================================
// RENTLOOP - DATABASE MODELS
// =========================================

const { DataTypes: T } = require("sequelize");
const sequelize = require("./db");


// =========================================
// USER
// =========================================

const User = sequelize.define("User", {

    name: T.STRING,

    email: {
        type: T.STRING,
        allowNull: false,
        unique: true
    },

    passwordHash: T.STRING,

    googleId: {
        type: T.STRING,
        unique: true
    },

    picture: T.STRING(500),

    phone: T.STRING(15),

    role: {
        type: T.ENUM("user", "admin"),
        defaultValue: "user"
    }

});


User.prototype.toJSON = function () {

    const {
        passwordHash,
        googleId,
        ...rest
    } = this.get();

    return rest;

};


// =========================================
// PRODUCT
// =========================================

const Product = sequelize.define("Product", {

    title: {
        type: T.STRING,
        allowNull: false
    },

    category: {
        type: T.STRING,
        defaultValue: "Other"
    },

    description: T.TEXT,

    images: T.JSON,

    actualPrice: {
        type: T.DOUBLE,
        allowNull: false
    },

    rentPrice: {
        type: T.DOUBLE,
        allowNull: false
    },

    durationUnit: {
        type: T.ENUM("day", "week", "month"),
        defaultValue: "day"
    },

    minUnits: {
        type: T.INTEGER,
        defaultValue: 1
    },

    maxUnits: {
        type: T.INTEGER,
        defaultValue: 30
    },

    deposit: {
        type: T.DOUBLE,
        defaultValue: 0
    },

    condition: {
        type: T.ENUM("new", "good", "fair"),
        defaultValue: "good"
    },

    city: T.STRING,

    area: T.STRING,

    status: {
        type: T.ENUM("available", "hidden"),
        defaultValue: "available"
    },

    ratingAvg: {
        type: T.DOUBLE,
        defaultValue: 0
    },

    ratingCount: {
        type: T.INTEGER,
        defaultValue: 0
    },

    timesRented: {
        type: T.INTEGER,
        defaultValue: 0
    },

    ownerName: T.STRING,

    ownerPhone: T.STRING(15),

    commissionPct: {
        type: T.DOUBLE,
        defaultValue: 10
    },

    commissionManual: {
        type: T.BOOLEAN,
        defaultValue: false
    }

}, {

    indexes: [
        {
            fields: ["status", "category"]
        },
        {
            fields: ["city"]
        }
    ]

});


// =========================================
// RENTAL / BOOKING
// =========================================

const Rental = sequelize.define("Rental", {

    // Maps to the actual MySQL column UserId
    userId: {
        type: T.INTEGER,
        allowNull: true,
        field: "UserId"
    },

    // Maps to the actual MySQL column ProductId
    productId: {
        type: T.INTEGER,
        allowNull: true,
        field: "ProductId"
    },

    units: {
        type: T.INTEGER,
        allowNull: false
    },

    unitType: T.STRING(10),

    startDate: {
        type: T.DATEONLY,
        allowNull: false
    },

    endDate: {
        type: T.DATEONLY,
        allowNull: false
    },

    rentAmount: T.DOUBLE,

    deposit: T.DOUBLE,

    total: T.DOUBLE,

    commissionPct: T.DOUBLE,

    commissionAmount: T.DOUBLE,

    ownerPayout: T.DOUBLE,

    paymentMethod: {
        type: T.ENUM("online", "cod"),
        defaultValue: "online"
    },

    paymentStatus: {
        type: T.ENUM("unpaid", "paid"),
        defaultValue: "unpaid"
    },

    upiTransactionId: {
        type: T.STRING(100),
        allowNull: true
    },

    status: {
        type: T.ENUM(
            "pending",
            "reserved",
            "active",
            "returned",
            "closed",
            "cancelled",
            "expired",
            "refund_due"
        ),
        defaultValue: "pending"
    },

    holdExpires: T.DATE,

    paidAt: T.DATE,

    damageNote: T.STRING(500),

    depositRefunded: {
        type: T.BOOLEAN,
        defaultValue: false
    }

}, {

    indexes: [
        {
            fields: [
                "ProductId",
                "status",
                "startDate",
                "endDate"
            ]
        },
        {
            fields: ["UserId"]
        }
    ]

});


// =========================================
// REVIEW
// =========================================

const Review = sequelize.define("Review", {

    rating: {
        type: T.INTEGER,
        allowNull: false
    },

    comment: T.STRING(500)

}, {

    indexes: [
        {
            unique: true,
            fields: ["RentalId"]
        }
    ]

});


// =========================================
// OWNER REQUESTS
// =========================================

const Lead = sequelize.define("Lead", {

    name: {
        type: T.STRING,
        allowNull: false
    },

    phone: {
        type: T.STRING(15),
        allowNull: false
    },

    itemName: {
        type: T.STRING,
        allowNull: false
    },

    expectedRent: T.STRING(60),

    city: T.STRING(60),

    note: T.STRING(500),

    // Complete product details submitted by the owner
    productDetails: {
        type: T.JSON,
        allowNull: true
    },

    // Product photos uploaded by the owner or image URLs
    images: {
        type: T.JSON,
        allowNull: true
    },

    status: {
        type: T.ENUM(
            "new",
            "contacted",
            "listed",
            "rejected"
        ),
        defaultValue: "new"
    }

});


// =========================================
// MACHINE LEARNING MODEL
// =========================================

const MLModel = sequelize.define("MLModel", {

    name: {
        type: T.STRING,
        unique: true
    },

    weights: T.JSON,

    meta: T.JSON

});


// =========================================
// ASSOCIATIONS
// =========================================

// User -> Rental

User.hasMany(Rental, {
    foreignKey: "userId"
});

Rental.belongsTo(User, {
    foreignKey: "userId"
});


// Product -> Rental

Product.hasMany(Rental, {
    foreignKey: "productId"
});

Rental.belongsTo(Product, {
    foreignKey: "productId"
});


// Product -> Review

Product.hasMany(Review, {
    foreignKey: "ProductId"
});

Review.belongsTo(Product, {
    foreignKey: "ProductId"
});


// User -> Review

User.hasMany(Review, {
    foreignKey: "UserId"
});

Review.belongsTo(User, {
    foreignKey: "UserId"
});


// Rental -> Review

Rental.hasOne(Review, {
    foreignKey: "RentalId"
});

Review.belongsTo(Rental, {
    foreignKey: "RentalId"
});


// =========================================
// EXPORT
// =========================================

module.exports = {
    sequelize,
    User,
    Product,
    Rental,
    Review,
    MLModel,
    Lead
};