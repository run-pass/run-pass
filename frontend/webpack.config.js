const HtmlWebpackPlugin = require("html-webpack-plugin");
const { BundleAnalyzerPlugin } = require("webpack-bundle-analyzer");
const TerserPlugin = require("terser-webpack-plugin");
const CssMinimizerPlugin = require("css-minimizer-webpack-plugin");
const path = require("path");
const RobotstxtPlugin = require("robotstxt-webpack-plugin");
const webpack = require("webpack");

module.exports = {
  mode: "production", // Enable production optimizations
  target: "browserslist",
  entry: "./src/index.tsx",
  cache: {
    type: "filesystem", // Enable persistent caching
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: [
          {
            loader: "thread-loader",
            options: {
              workers: 2, // Adjust based on CPU cores
            },
          },
          {
            loader: "ts-loader",
            options: {
              happyPackMode: true, // Enable for thread-loader compatibility
            },
          },
        ],
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: ["style-loader", "css-loader"],
      },
      {
        test: /\.(png|svg)$/,
        type: "asset/resource",
      },
    ],
  },
  resolve: {
    extensions: [".tsx", ".ts", ".js"],
  },
  output: {
    filename: "bundle.[contenthash].js", // Cache-busting
    path: path.resolve(__dirname, "./dist"),
    clean: true, // Clean output dir before emit
  },
  optimization: {
    splitChunks: {
      chunks: "all", // Code splitting for all chunks
    },
    runtimeChunk: "single", // Separate runtime chunk
    minimize: true,
    minimizer: [
      new TerserPlugin({
        terserOptions: {
          format: {
            comments: false,
          },
        },
        extractComments: false,
      }),
      new CssMinimizerPlugin(),
    ],
  },
  plugins: [
    // Lets CI point a preview build at a preview Worker. Defaults to production
    // so local builds and any un-configured build behave exactly as before.
    new webpack.DefinePlugin({
      "process.env.API_BASE_URL": JSON.stringify(
        process.env.API_BASE_URL || "https://prod-api.getrunpass.com",
      ),
    }),
    new HtmlWebpackPlugin({
      template: "./src/index.html",
      apiOrigin: new URL(process.env.API_BASE_URL || "https://prod-api.getrunpass.com").origin,
      favicon: "./src/assets/favicon.ico",
      minify: {
        collapseWhitespace: true,
        removeComments: true,
        removeRedundantAttributes: true,
        useShortDoctype: true,
        removeEmptyAttributes: true,
        removeStyleLinkTypeAttributes: true,
        keepClosingSlash: true,
        minifyJS: true,
        minifyCSS: true,
        minifyURLs: true,
      },
    }),
    // new BundleAnalyzerPlugin(),
    new RobotstxtPlugin({
      policy: [
        {
          userAgent: '*',
          allow: '/',
        },
      ],
    }),
  ],
};
