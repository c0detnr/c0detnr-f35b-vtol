#pragma once

#include "geography.h"

namespace astra {

struct Tree {
	double x, y, z, h;
	int color;
};

struct Chunk {
	std::vector<float> data;
	std::vector<int32_t> index;
	// Only filled for split requests: instanced trees, and per land vertex its normal and forest density.
	std::vector<Tree> trees;
	std::vector<std::array<float, 4>> relief;
};

struct Request {
	std::string kind;
	double x, z;
	int level, quality, i, j;
	bool split = false;
};

class Generator {
	struct Ring {
		double left, top, right, bottom, step;
	};

	Geography &g;
	const double x, z;
	const int level, quality;
	const bool split;
	Chunk mesh;
	// Split requests only: what the walls of the current building look like, its foot and the height of its roof.
	int facade = -1;
	double foot = 0, top = 0;

	void point(double a, double y, double b, int c, double u = 0, double v = 0, int type = 0);
	void face(const XYZ &a, const XYZ &b, const XYZ &c, const XYZ &d, double w, double h, int color, int type = 0);
	void flat(double a, double y, double b, double w, double d, int c, int type);
	void solid(const Solid &b);
	void block(double a, double y, double b, double w, double h, double d, int c, int type = 0, int roof = 0xc3c6bc,
	           bool pad = false);
	void contact(double a, double y, double b, double w, double d, int c);
	void tree(double a, double y, double b, double h, int c);
	double aridity(double a, double b);
	bool snowy(double a, double b, double y);
	static int mix(int a, int b, double t);
	void terrain();
	void network(const std::vector<Ring> &rings);
	void countryside();
	void places();
	void girder(const XYZ &a, const XYZ &b, double width, int color);
	void strait();
	void portDetail(City &t);
	void settlement(City &t, bool small);

	Generator(Geography &geo, const Request &request);

  public:
	static Chunk generate(Geography &geo, const Request &request);
};

} // namespace astra
